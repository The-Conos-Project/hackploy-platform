package api

import (
	"context"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"net"
	"net/http"
	"net/url"
	"os"
	"os/exec"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/go-chi/chi/v5"
	"golang.org/x/crypto/ssh"
	"golang.org/x/net/websocket"

	"github.com/The-Conos-Project/hackploy-platform/internal/store"
)

// Web shell: a real SSH session into the student's own lab, streamed to the
// browser over a WebSocket. The server logs in exactly like `ssh -p PORT
// user@host` would (same user, same per-lab password, same PTY), so the
// student gets the identical shell without needing an SSH client.
//
// Protocol
//
//	client -> server  text JSON  {"t":"i","d":"<input>"} | {"t":"r","c":cols,"r":rows}
//	server -> client  binary     raw terminal output

const (
	shellIdleTimeout = 30 * time.Minute
	shellMaxInput    = 64 * 1024
)

type shellMsg struct {
	T string `json:"t"`
	D string `json:"d,omitempty"`
	C int    `json:"c,omitempty"`
	R int    `json:"r,omitempty"`
}

func (s *Server) labShell(w http.ResponseWriter, r *http.Request) {
	sess := sessionFrom(r)
	inst, err := s.store.GetInstance(chi.URLParam(r, "id"))
	if err != nil || inst == nil {
		writeErr(w, http.StatusNotFound, "not found")
		return
	}
	// Only the lab's owner gets a shell; an admin must not silently type into a
	// student's machine.
	if inst.UserID != sess.Subject {
		writeErr(w, http.StatusForbidden, "forbidden")
		return
	}
	if inst.Status != "running" || inst.HostPort == nil || inst.ConnectionType != "ssh" {
		writeErr(w, http.StatusConflict, "lab is not running")
		return
	}
	if inst.ExpiresAt != nil && inst.ExpiresAt.Before(time.Now().UTC()) {
		writeErr(w, http.StatusConflict, "lab expired")
		return
	}

	srv := websocket.Server{
		// Same-origin only: the session cookie rides along on the upgrade, so a
		// foreign page must not be able to open a shell (cross-site WebSocket
		// hijacking).
		Handshake: func(cfg *websocket.Config, req *http.Request) error {
			return checkSameOrigin(req)
		},
		Handler: func(ws *websocket.Conn) { s.runShell(ws, inst) },
	}
	srv.ServeHTTP(w, r)
}

func checkSameOrigin(r *http.Request) error {
	origin := r.Header.Get("Origin")
	if origin == "" {
		return fmt.Errorf("missing origin")
	}
	u, err := url.Parse(origin)
	if err != nil {
		return fmt.Errorf("bad origin")
	}
	host := r.Host
	if fwd := r.Header.Get("X-Forwarded-Host"); fwd != "" {
		host = fwd
	}
	if strings.EqualFold(u.Host, host) {
		return nil
	}
	// Vite dev server proxies the API from :5173.
	if u.Hostname() == "localhost" || u.Hostname() == "127.0.0.1" {
		if h, _, _ := net.SplitHostPort(host); h == "localhost" || h == "127.0.0.1" {
			return nil
		}
	}
	return fmt.Errorf("cross-origin shell refused")
}

func (s *Server) runShell(ws *websocket.Conn, inst *store.Instance) {
	defer ws.Close()
	ws.PayloadType = websocket.BinaryFrame

	fail := func(msg string) {
		_, _ = ws.Write([]byte("\r\n\x1b[31m" + msg + "\x1b[0m\r\n"))
	}

	client, err := dialLab(inst)
	if err != nil {
		log.Printf("webshell %s: %v", inst.ID, err)
		fail("Could not reach the lab over SSH. Try again in a few seconds.")
		return
	}
	defer client.Close()

	session, err := client.NewSession()
	if err != nil {
		fail("SSH session failed.")
		return
	}
	defer session.Close()

	stdin, _ := session.StdinPipe()
	stdout, _ := session.StdoutPipe()
	stderr, _ := session.StderrPipe()

	modes := ssh.TerminalModes{ssh.ECHO: 1, ssh.TTY_OP_ISPEED: 14400, ssh.TTY_OP_OSPEED: 14400}
	if err := session.RequestPty("xterm-256color", 30, 100, modes); err != nil {
		fail("Could not allocate a terminal.")
		return
	}
	if err := session.Shell(); err != nil {
		fail("Could not start the shell.")
		return
	}

	var wmu sync.Mutex
	send := func(b []byte) error {
		wmu.Lock()
		defer wmu.Unlock()
		_, err := ws.Write(b)
		return err
	}
	pump := func(rd io.Reader) {
		buf := make([]byte, 32*1024)
		for {
			n, err := rd.Read(buf)
			if n > 0 {
				if send(buf[:n]) != nil {
					return
				}
			}
			if err != nil {
				return
			}
		}
	}
	go pump(stdout)
	go pump(stderr)

	done := make(chan struct{})
	go func() {
		_ = session.Wait()
		close(done)
		_ = ws.Close()
	}()

	// Stop the shell when the lab's own deadline passes.
	var deadline <-chan time.Time
	if inst.ExpiresAt != nil {
		t := time.NewTimer(time.Until(*inst.ExpiresAt))
		defer t.Stop()
		deadline = t.C
	}
	go func() {
		select {
		case <-deadline:
			fail("Lab time is over.")
			_ = session.Close()
		case <-done:
		}
	}()

	for {
		_ = ws.SetReadDeadline(time.Now().Add(shellIdleTimeout))
		var raw string
		if err := websocket.Message.Receive(ws, &raw); err != nil {
			return
		}
		if len(raw) > shellMaxInput {
			continue
		}
		var m shellMsg
		if json.Unmarshal([]byte(raw), &m) != nil {
			continue
		}
		switch m.T {
		case "i":
			if _, err := stdin.Write([]byte(m.D)); err != nil {
				return
			}
		case "r":
			if m.C > 0 && m.R > 0 && m.C < 1000 && m.R < 500 {
				_ = session.WindowChange(m.R, m.C)
			}
		}
	}
}

// dialLab opens SSH to the lab the same way a student's ssh client would.
// The platform may run on the host (dev) or in a container next to the
// published port (production compose), so try the reachable routes in order.
func dialLab(inst *store.Instance) (*ssh.Client, error) {
	cfg := &ssh.ClientConfig{
		User: inst.Username,
		Auth: []ssh.AuthMethod{
			ssh.Password(inst.Password),
			ssh.KeyboardInteractive(func(_ string, _ string, qs []string, _ []bool) ([]string, error) {
				ans := make([]string, len(qs))
				for i := range ans {
					ans[i] = inst.Password
				}
				return ans, nil
			}),
		},
		// The lab is a container this server just started; its host key is
		// generated at boot and there is nothing to pin it against.
		HostKeyCallback: ssh.InsecureIgnoreHostKey(),
		Timeout:         4 * time.Second,
	}
	var lastErr error
	for _, addr := range labAddrs(inst) {
		c, err := ssh.Dial("tcp", addr, cfg)
		if err == nil {
			return c, nil
		}
		lastErr = err
	}
	if lastErr == nil {
		lastErr = fmt.Errorf("no route to lab")
	}
	return nil, lastErr
}

func labAddrs(inst *store.Instance) []string {
	port := strconv.Itoa(*inst.HostPort)
	addrs := []string{net.JoinHostPort("127.0.0.1", port)}
	if gw := defaultGateway(); gw != "" {
		addrs = append(addrs, net.JoinHostPort(gw, port))
	}
	if inst.ContainerID != "" {
		ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
		defer cancel()
		out, err := exec.CommandContext(ctx, "docker", "inspect", "--format",
			"{{range .NetworkSettings.Networks}}{{.IPAddress}} {{end}}", inst.ContainerID).Output()
		if err == nil {
			for _, ip := range strings.Fields(string(out)) {
				addrs = append(addrs, net.JoinHostPort(ip, "22"))
			}
		}
	}
	return addrs
}

// defaultGateway reads the IPv4 default route; inside a container that is the
// Docker host, where lab ports are published.
func defaultGateway() string {
	b, err := os.ReadFile("/proc/net/route")
	if err != nil {
		return ""
	}
	for _, line := range strings.Split(string(b), "\n")[1:] {
		f := strings.Fields(line)
		if len(f) < 3 || f[1] != "00000000" {
			continue
		}
		raw, err := hex.DecodeString(f[2])
		if err != nil || len(raw) != 4 {
			continue
		}
		// /proc/net/route stores the address little-endian.
		return net.IPv4(raw[3], raw[2], raw[1], raw[0]).String()
	}
	return ""
}
