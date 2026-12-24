package dockerx

import (
	"context"
	"encoding/json"
	"fmt"
	"os/exec"
	"strconv"
	"strings"
	"time"

	"github.com/google/uuid"
)

type StartRequest struct {
	ChallengeID   string
	ImageTag      string
	UserID        string
	Username      string
	Password      string
	ChallengeName string
	SetName       string
	TimeoutSec    int
	// FlagSalt is passed as HACKPLOY_FLAG_SALT for sets with per-lab flags.
	FlagSalt string
}

type RunningLab struct {
	InstanceID    string
	ContainerID   string
	ContainerName string
	HostPort      int
	Connection    string
	ExpiresAt     time.Time
	Username      string
	Password      string
}

func StartLab(ctx context.Context, req StartRequest) (*RunningLab, error) {
	if req.Username == "" || req.Password == "" {
		return nil, fmt.Errorf("challenge credentials missing")
	}
	if err := EnsureLabNetwork(ctx); err != nil {
		return nil, err
	}

	imageRef := req.ImageTag
	if !strings.Contains(imageRef, ":") {
		imageRef += ":latest"
	}
	if err := exec.CommandContext(ctx, "docker", "image", "inspect", imageRef).Run(); err != nil {
		return nil, fmt.Errorf("image not found (%s): rebuild the lab", imageRef)
	}

	internalPort := 22
	out, _ := exec.CommandContext(ctx, "docker", "image", "inspect",
		"--format", "{{json .Config.ExposedPorts}}", imageRef).Output()
	exposed := strings.TrimSpace(string(out))
	if exposed != "" && exposed != "null" {
		var ports map[string]any
		if json.Unmarshal([]byte(exposed), &ports) == nil {
			for k := range ports {
				if strings.HasSuffix(k, "/tcp") {
					n, _ := strconv.Atoi(strings.TrimSuffix(k, "/tcp"))
					if n == 22 {
						internalPort = 22
						break
					}
					if n > 0 {
						internalPort = n
					}
				}
			}
		}
	}

	// Fresh container every start from the built image (writable layer starts clean).
	userPart := req.UserID
	if len(userPart) > 8 {
		userPart = userPart[:8]
	}
	name := fmt.Sprintf("hackploy-%s-%s-%d", userPart, req.ChallengeID, time.Now().Unix())
	args := []string{
		"run", "-d",
		"--name", name,
		"--network", LabNetworkName,
		"--memory", "512m",
		"--memory-swap", "512m",
		"--cpus", "0.5",
		// A fork bomb in one lab must not take down the host.
		"--pids-limit", "256",
		// Drop capabilities student labs never need (raw sockets let one lab
		// spoof/sniff the bridge; mknod/setfcap/setpcap/net_admin are escape aids).
		"--cap-drop", "NET_RAW",
		"--cap-drop", "MKNOD",
		"--cap-drop", "SETFCAP",
		"--cap-drop", "SETPCAP",
		"--cap-drop", "AUDIT_CONTROL",
		"--cap-drop", "SYS_ADMIN",
		"--cap-drop", "NET_ADMIN",
		"-p", fmt.Sprintf("0.0.0.0::%d", internalPort),
		"-e", "CTF_USER=" + req.Username,
		"-e", "CTF_PASSWORD=" + req.Password,
		"-e", "SSH_USER=" + req.Username,
		"-e", "SSH_PASSWORD=" + req.Password,
		"--label", "hackploy.instance=1",
		"--label", "hackploy.challenge_id=" + req.ChallengeID,
		"--label", "hackploy.user_id=" + req.UserID,
		"--label", "hackploy.image=" + imageRef,
	}
	if req.FlagSalt != "" {
		args = append(args, "-e", "HACKPLOY_FLAG_SALT="+req.FlagSalt)
	}
	if req.ChallengeName != "" && req.ChallengeName != req.SetName {
		args = append(args, "-e", "CHALLENGE_NAME="+req.ChallengeName)
	}
	args = append(args, imageRef)

	cmd := exec.CommandContext(ctx, "docker", args...)
	out, err := cmd.CombinedOutput()
	if err != nil {
		return nil, fmt.Errorf("docker run: %w (%s)", err, strings.TrimSpace(string(out)))
	}
	containerID := strings.TrimSpace(string(out))

	var hostPort int
	for i := 0; i < 20; i++ {
		portOut, err := exec.CommandContext(ctx, "docker", "port", containerID, fmt.Sprintf("%d/tcp", internalPort)).Output()
		if err == nil {
			line := strings.TrimSpace(string(portOut))
			// 0.0.0.0:32768
			if idx := strings.LastIndex(line, ":"); idx >= 0 {
				hostPort, _ = strconv.Atoi(line[idx+1:])
				if hostPort > 0 {
					break
				}
			}
		}
		time.Sleep(250 * time.Millisecond)
	}
	if hostPort == 0 {
		_ = StopLab(ctx, containerID)
		return nil, fmt.Errorf("docker did not publish a host port")
	}

	// Apply the per-lab password inside the container. Works for any image that
	// ships chpasswd, so older packs that bake a fixed password are covered too.
	password := req.Password
	if req.Username != "" && req.Password != "" {
		if err := SetPassword(ctx, containerID, req.Username, req.Password); err != nil {
			_ = StopLab(ctx, containerID)
			return nil, fmt.Errorf("could not set lab password: %w", err)
		}
	}

	timeout := req.TimeoutSec
	if timeout <= 0 {
		timeout = 7200
	}
	conn := "ssh"
	if internalPort != 22 {
		conn = "tcp"
	}
	return &RunningLab{
		InstanceID:    uuid.NewString()[:8],
		ContainerID:   containerID,
		ContainerName: name,
		HostPort:      hostPort,
		Connection:    conn,
		ExpiresAt:     time.Now().UTC().Add(time.Duration(timeout) * time.Second),
		Username:      req.Username,
		Password:      password,
	}, nil
}

// SetPassword runs chpasswd as root inside the container. The secret goes
// over stdin, never argv, so it does not show up in `ps`.
func SetPassword(ctx context.Context, containerID, username, password string) error {
	if strings.ContainsAny(username, ":\n") || strings.ContainsAny(password, "\n") {
		return fmt.Errorf("invalid credentials")
	}
	var lastErr error
	// sshd images can take a moment before the exec endpoint is ready.
	for i := 0; i < 10; i++ {
		cmd := exec.CommandContext(ctx, "docker", "exec", "-i", "-u", "root", containerID, "chpasswd")
		cmd.Stdin = strings.NewReader(username + ":" + password + "\n")
		out, err := cmd.CombinedOutput()
		if err == nil {
			return nil
		}
		lastErr = fmt.Errorf("%w (%s)", err, strings.TrimSpace(string(out)))
		time.Sleep(300 * time.Millisecond)
	}
	return lastErr
}

func StopLab(ctx context.Context, containerID string) error {
	// Destroy the container entirely — next start is a fresh image copy.
	_ = exec.CommandContext(ctx, "docker", "rm", "-f", containerID).Run()
	return nil
}

func ContainerRunning(ctx context.Context, containerID string) bool {
	if containerID == "" {
		return false
	}
	out, err := exec.CommandContext(ctx, "docker", "inspect",
		"--format", "{{.State.Running}}", containerID).Output()
	if err != nil {
		return false
	}
	return strings.TrimSpace(string(out)) == "true"
}

func CountRunningForUser(ctx context.Context, userID string) (int, error) {
	out, err := exec.CommandContext(ctx, "docker", "ps",
		"--filter", "label=hackploy.user_id="+userID,
		"--filter", "status=running",
		"--format", "{{.ID}}").Output()
	if err != nil {
		return 0, err
	}
	lines := strings.Split(strings.TrimSpace(string(out)), "\n")
	n := 0
	for _, line := range lines {
		if strings.TrimSpace(line) != "" {
			n++
		}
	}
	return n, nil
}
