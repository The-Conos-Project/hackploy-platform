package api

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"net/http"

	"github.com/The-Conos-Project/hackploy-platform/internal/auth"
	"github.com/The-Conos-Project/hackploy-platform/internal/store"
)

var errStaleSession = errors.New("session no longer valid")

// passwordFingerprint is stored in the session cookie (signed), never the
// password or its hash.
func passwordFingerprint(secret, material string) string {
	mac := hmac.New(sha256.New, []byte(secret))
	_, _ = mac.Write([]byte("pwv|" + material))
	return hex.EncodeToString(mac.Sum(nil))[:16]
}

func adminFingerprint(secret, adminPW string) string {
	return passwordFingerprint(secret, "admin|"+adminPW)
}

func studentFingerprint(secret, passwordHash string) string {
	return passwordFingerprint(secret, "student|"+passwordHash)
}

// validSession reads the cookie and checks it still matches the current
// password: admin sessions end when ADMIN_PASSWORD changes; student sessions
// end when the password changes or the account is gone.
func validSession(sessions *auth.Manager, st *store.Store, secret, adminPW string, r *http.Request) (*auth.Session, error) {
	sess, err := sessions.FromRequest(r)
	if err != nil {
		return nil, err
	}
	if sess.Role == auth.RoleAdmin {
		if !constEq(sess.PWV, adminFingerprint(secret, adminPW)) {
			return nil, errStaleSession
		}
		return sess, nil
	}
	u, err := st.GetUserByID(sess.Subject)
	if err != nil || u == nil {
		return nil, errStaleSession
	}
	if !constEq(sess.PWV, studentFingerprint(secret, u.PasswordHash)) {
		return nil, errStaleSession
	}
	return sess, nil
}

func (s *Server) session(r *http.Request) (*auth.Session, error) {
	return validSession(s.sessions, s.store, s.cfg.SecretKey, s.cfg.AdminPassword, r)
}

func (h *authHandlers) session(r *http.Request) (*auth.Session, error) {
	return validSession(h.sessions, h.store, h.secret, h.adminPW, r)
}
