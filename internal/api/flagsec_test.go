package api

import (
	"encoding/json"
	"strings"
	"testing"

	"github.com/The-Conos-Project/hackploy-platform/internal/auth"
	"github.com/The-Conos-Project/hackploy-platform/internal/config"
	"github.com/The-Conos-Project/hackploy-platform/internal/store"
)

func TestDynamicFlagShape(t *testing.T) {
	got := DynamicFlag("salt-a", "CN{lb_cat_the_note}")
	if !strings.HasPrefix(got, "CN{lb_cat_the_note_") || !strings.HasSuffix(got, "}") || len(got) != len("CN{lb_cat_the_note}")+9 {
		t.Fatalf("unexpected dynamic flag %q", got)
	}
	if DynamicFlag("salt-b", "CN{lb_cat_the_note}") == got {
		t.Fatal("different salts must give different flags")
	}
	if DynamicFlag("", "CN{x}") != "CN{x}" {
		t.Fatal("empty salt must return base")
	}
}

// Known vector shared with ctf-challenges tools/hpflag.h (see its test).
func TestDynamicFlagVector(t *testing.T) {
	if got := DynamicFlag("0123456789abcdef", "CN{test_flag}"); got != "CN{test_flag_047b3a7c}" {
		t.Fatalf("vector mismatch: %q", got)
	}
}

func TestFlagAccepted(t *testing.T) {
	base := "CN{x}"
	dyn := DynamicFlag("s1", base)
	cases := []struct {
		name      string
		submitted string
		dynamic   bool
		admin     bool
		want      bool
	}{
		{"static base", base, false, false, true},
		{"static wrong", "CN{y}", false, false, false},
		{"dynamic base rejected for student", base, true, false, false},
		{"dynamic base ok for admin", base, true, true, true},
		{"dynamic per-lab", dyn, true, false, true},
		{"dynamic other lab", DynamicFlag("s2", base), true, false, false},
	}
	for _, c := range cases {
		if got := flagAccepted(c.submitted, base, c.dynamic, []string{"", "s1"}, c.admin); got != c.want {
			t.Errorf("%s: got %v want %v", c.name, got, c.want)
		}
	}
}

func TestPublicChallengeHidesFlags(t *testing.T) {
	s := &Server{cfg: config.Config{SecretKey: "k"}}
	ch := store.Challenge{
		Flags:       `[{"flag":"CN{secret}","points":50,"hints":["h"]}]`,
		Credentials: `{"username":"user","password":"user"}`,
		SourcePath:  "/data/x",
	}
	student := &auth.Session{Role: auth.RoleStudent}
	out := s.publicChallenge(ch, student)
	if strings.Contains(out.Flags, "secret") || out.SourcePath != "" || strings.Contains(out.Credentials, "user") {
		t.Fatalf("leaked: %+v", out)
	}
	var specs []publicFlagSpec
	if err := json.Unmarshal([]byte(out.Flags), &specs); err != nil || len(specs) != 1 || specs[0].Points != 50 || len(specs[0].Hints) != 1 {
		t.Fatalf("specs not preserved: %s", out.Flags)
	}
	// Key in challenge specs must equal key in submitted_flags so the UI can match.
	sub := s.publicSubmitted(`["CN{secret}"]`, student)
	if !strings.Contains(sub, specs[0].Flag) {
		t.Fatalf("submitted key %s does not match spec key %s", sub, specs[0].Flag)
	}
	admin := &auth.Session{Role: auth.RoleAdmin}
	if s.publicChallenge(ch, admin).Flags != ch.Flags {
		t.Fatal("admin should see real flags")
	}
}
