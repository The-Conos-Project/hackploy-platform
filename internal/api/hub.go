package api

import (
	"bufio"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"regexp"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/go-chi/chi/v5"

	"github.com/The-Conos-Project/hackploy-platform/internal/challenges"
)

// Hackploy Hub: the published packs in The-Conos-Project/ctf-challenges.
// Admins browse them here and import one with a click. The server builds the
// download URL itself from the Hub index, so only listed packs can be fetched.

const defaultHubURL = "https://raw.githubusercontent.com/The-Conos-Project/ctf-challenges/main/challenges"

type hubPack struct {
	Name        string `json:"name"`
	DisplayName string `json:"display_name"`
	Description string `json:"description"`
	Stations    int    `json:"stations"`
	Points      int    `json:"points"`
	Imported    bool   `json:"imported"`
	BuildStatus string `json:"build_status,omitempty"`
}

var (
	hubMu      sync.Mutex
	hubCache   []hubPack
	hubFetched time.Time
	hubName    = regexp.MustCompile(`^[a-z0-9][a-z0-9-]{0,63}$`)
	reStations = regexp.MustCompile(`(\d+) ta stansiya`)
	rePoints   = regexp.MustCompile(`jami (\d+) ball`)
)

func hubBase() string {
	if v := strings.TrimRight(strings.TrimSpace(os.Getenv("HACKPLOY_HUB_URL")), "/"); v != "" {
		return v
	}
	return defaultHubURL
}

func hubGet(ctx context.Context, url string, limit int64) ([]byte, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("User-Agent", "Hackploy/2.0")
	resp, err := (&http.Client{Timeout: 20 * time.Second}).Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("hub returned %d", resp.StatusCode)
	}
	return io.ReadAll(io.LimitReader(resp.Body, limit))
}

// loadHub returns the Hub's packs, cached for ten minutes.
func loadHub(ctx context.Context, force bool) ([]hubPack, error) {
	hubMu.Lock()
	defer hubMu.Unlock()
	if !force && hubCache != nil && time.Since(hubFetched) < 10*time.Minute {
		return append([]hubPack(nil), hubCache...), nil
	}
	raw, err := hubGet(ctx, hubBase()+"/index.json", 256<<10)
	if err != nil {
		return nil, err
	}
	var idx struct {
		Packages []string `json:"packages"`
	}
	if err := json.Unmarshal(raw, &idx); err != nil {
		return nil, fmt.Errorf("bad hub index")
	}
	packs := make([]hubPack, len(idx.Packages))
	var wg sync.WaitGroup
	for i, name := range idx.Packages {
		if !hubName.MatchString(name) {
			continue
		}
		wg.Add(1)
		go func(i int, name string) {
			defer wg.Done()
			p := hubPack{Name: name, DisplayName: name}
			if md, err := hubGet(ctx, fmt.Sprintf("%s/%s/%s.md", hubBase(), name, name), 256<<10); err == nil {
				parseHubMarkdown(string(md), &p)
			}
			packs[i] = p
		}(i, name)
	}
	wg.Wait()
	out := packs[:0]
	for _, p := range packs {
		if p.Name != "" {
			out = append(out, p)
		}
	}
	hubCache, hubFetched = out, time.Now()
	return append([]hubPack(nil), out...), nil
}

// parseHubMarkdown reads the frontmatter and the "N ta stansiya, jami M ball" line.
func parseHubMarkdown(md string, p *hubPack) {
	sc := bufio.NewScanner(strings.NewReader(md))
	inFront := false
	for sc.Scan() {
		line := sc.Text()
		if strings.TrimSpace(line) == "---" {
			if inFront {
				break
			}
			inFront = true
			continue
		}
		if !inFront {
			continue
		}
		k, v, ok := strings.Cut(line, ":")
		if !ok {
			continue
		}
		v = strings.TrimSpace(v)
		switch strings.TrimSpace(k) {
		case "display_name":
			p.DisplayName = v
		case "description":
			p.Description = v
		}
	}
	if m := reStations.FindStringSubmatch(md); m != nil {
		p.Stations, _ = strconv.Atoi(m[1])
	}
	if m := rePoints.FindStringSubmatch(md); m != nil {
		p.Points, _ = strconv.Atoi(m[1])
	}
}

func (s *Server) listHub(w http.ResponseWriter, r *http.Request) {
	packs, err := loadHub(r.Context(), r.URL.Query().Get("refresh") == "1")
	if err != nil {
		writeErr(w, http.StatusBadGateway, "hub unavailable")
		return
	}
	// Mark packs already on this platform (one image per pack).
	status := map[string]string{}
	if list, err := s.store.ListChallenges(); err == nil {
		for _, ch := range list {
			if _, seen := status[ch.ImageTag]; !seen || ch.BuildStatus != "ready" {
				status[ch.ImageTag] = ch.BuildStatus
			}
		}
	}
	for i := range packs {
		if st, ok := status["hackploy-"+packs[i].Name]; ok {
			packs[i].Imported = true
			packs[i].BuildStatus = st
		}
	}
	writeJSON(w, http.StatusOK, map[string]any{"packages": packs, "source": hubBase()})
}

func (s *Server) importHub(w http.ResponseWriter, r *http.Request) {
	name := chi.URLParam(r, "name")
	if !hubName.MatchString(name) {
		writeErr(w, http.StatusBadRequest, "invalid pack")
		return
	}
	packs, err := loadHub(r.Context(), false)
	if err != nil {
		writeErr(w, http.StatusBadGateway, "hub unavailable")
		return
	}
	listed := false
	for _, p := range packs {
		listed = listed || p.Name == name
	}
	if !listed {
		writeErr(w, http.StatusNotFound, "not found")
		return
	}
	ctx, cancel := context.WithTimeout(r.Context(), 2*time.Minute)
	defer cancel()
	req, _ := http.NewRequestWithContext(ctx, http.MethodGet, fmt.Sprintf("%s/%s/%s.tar.gz", hubBase(), name, name), nil)
	req.Header.Set("User-Agent", "Hackploy/2.0")
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		writeErr(w, http.StatusBadGateway, "download failed")
		return
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		writeErr(w, http.StatusBadGateway, "download failed")
		return
	}
	result, err := challenges.ImportTarGz(s.store, s.cfg.DataDir, resp.Body)
	if err != nil {
		writeErr(w, http.StatusBadRequest, err.Error())
		return
	}
	s.triggerBuildAfterImport(result.ImageTag, result.SourceDir, result.ChallengeIDs)
	writeJSON(w, http.StatusCreated, result)
}
