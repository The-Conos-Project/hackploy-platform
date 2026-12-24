package api

import (
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/hex"
	"encoding/json"
	"strings"

	"github.com/The-Conos-Project/hackploy-platform/internal/auth"
	"github.com/The-Conos-Project/hackploy-platform/internal/store"
)

// Flag secrecy
//
// Base flags (CN{...} from hackploy.json) never leave the server for students.
// Everywhere a student would see a flag value (challenge specs, submitted_flags,
// "accepted"), the server sends an opaque key instead: "k:" + HMAC(secret, base).
// The UI only compares values for equality, so it keeps working unchanged.
//
// Per-lab flags
//
// Sets that declare "dynamic_flags": true get a random salt per lab instance.
// The salt reaches the container as HACKPLOY_FLAG_SALT; the lab's checker/ask
// binaries print DynamicFlag(salt, base) instead of the base flag. The server
// stores the *base* flag in submitted_flags once a dynamic flag matches, so all
// scoring code (boards, bloods, profiles) keeps keying on base flags.

func (s *Server) flagKey(base string) string {
	mac := hmac.New(sha256.New, []byte(s.cfg.SecretKey))
	_, _ = mac.Write([]byte("flagkey|" + base))
	return "k:" + hex.EncodeToString(mac.Sum(nil))[:16]
}

// DynamicFlag turns CN{inner} into CN{inner_<8 hex>} for one lab instance.
// Must match tools/hpflag.h in ctf-challenges.
func DynamicFlag(salt, base string) string {
	if salt == "" || !strings.HasSuffix(base, "}") {
		return base
	}
	mac := hmac.New(sha256.New, []byte(salt))
	_, _ = mac.Write([]byte(base))
	return strings.TrimSuffix(base, "}") + "_" + hex.EncodeToString(mac.Sum(nil))[:8] + "}"
}

func randomHex(nBytes int) string {
	b := make([]byte, nBytes)
	if _, err := rand.Read(b); err != nil {
		panic(err)
	}
	return hex.EncodeToString(b)
}

func constEq(a, b string) bool {
	return subtle.ConstantTimeCompare([]byte(a), []byte(b)) == 1
}

// flagAccepted reports whether submitted matches base for a challenge.
// Dynamic challenges require the per-lab value from one of the given salts;
// admins may also submit the base flag (practice/testing).
func flagAccepted(submitted, base string, dynamic bool, salts []string, isAdmin bool) bool {
	if !dynamic || isAdmin {
		if constEq(submitted, base) {
			return true
		}
	}
	if !dynamic {
		return false
	}
	for _, salt := range salts {
		if salt != "" && constEq(submitted, DynamicFlag(salt, base)) {
			return true
		}
	}
	return false
}

func isAdmin(sess *auth.Session) bool {
	return sess != nil && sess.Role == auth.RoleAdmin
}

type publicFlagSpec struct {
	Flag        string   `json:"flag"`
	Points      int      `json:"points"`
	MaxAttempts int      `json:"max_attempts,omitempty"`
	Description string   `json:"description,omitempty"`
	Hints       []string `json:"hints,omitempty"`
}

// publicChallenge strips secrets from a challenge for non-admin viewers.
func (s *Server) publicChallenge(ch store.Challenge, sess *auth.Session) store.Challenge {
	if isAdmin(sess) {
		return ch
	}
	var specs []publicFlagSpec
	_ = json.Unmarshal([]byte(ch.Flags), &specs)
	out := make([]publicFlagSpec, 0, len(specs))
	for _, spec := range specs {
		if spec.Flag == "" {
			continue
		}
		spec.Flag = s.flagKey(spec.Flag)
		out = append(out, spec)
	}
	b, _ := json.Marshal(out)
	ch.Flags = string(b)
	ch.SourcePath = ""
	ch.Credentials = "{}"
	return ch
}

// publicSubmitted maps a submitted_flags JSON array to opaque keys for students.
func (s *Server) publicSubmitted(raw string, sess *auth.Session) string {
	if isAdmin(sess) {
		return raw
	}
	var flags []string
	_ = json.Unmarshal([]byte(raw), &flags)
	out := make([]string, 0, len(flags))
	for _, f := range flags {
		out = append(out, s.flagKey(f))
	}
	b, _ := json.Marshal(out)
	return string(b)
}

func (s *Server) publicFlag(base string, sess *auth.Session) string {
	if isAdmin(sess) {
		return base
	}
	return s.flagKey(base)
}

// publicInstance returns a copy safe to send to the instance owner.
func (s *Server) publicInstance(inst *store.Instance, sess *auth.Session) store.Instance {
	out := *inst
	out.SubmittedFlags = s.publicSubmitted(inst.SubmittedFlags, sess)
	out.ContainerID = ""
	return out
}
