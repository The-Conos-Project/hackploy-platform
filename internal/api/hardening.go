package api

import (
	"net/http"
	"strings"
)

// securityHeaders sets browser protections on every response: no framing
// (clickjacking), no MIME sniffing, a strict referrer and no powerful APIs.
func securityHeaders(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		h := w.Header()
		h.Set("X-Content-Type-Options", "nosniff")
		h.Set("X-Frame-Options", "DENY")
		h.Set("Referrer-Policy", "strict-origin-when-cross-origin")
		h.Set("Content-Security-Policy", "frame-ancestors 'none'; base-uri 'self'; object-src 'none'")
		h.Set("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=()")
		next.ServeHTTP(w, r)
	})
}

// sameOriginWrites refuses state-changing API calls sent by a browser from
// another site (CSRF defence in depth on top of SameSite=Lax cookies).
// Requests without an Origin header (CLI tools, server-to-server) pass.
func sameOriginWrites(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.Method {
		case http.MethodGet, http.MethodHead, http.MethodOptions:
		default:
			if strings.HasPrefix(r.URL.Path, "/api/") && r.Header.Get("Origin") != "" {
				if err := checkSameOrigin(r); err != nil {
					writeErr(w, http.StatusForbidden, "cross-origin request refused")
					return
				}
			}
		}
		next.ServeHTTP(w, r)
	})
}

// Request body caps: 1 MiB for JSON, 200 MiB for challenge pack uploads.
const (
	maxBodyBytes   = 1 << 20
	maxUploadBytes = 200 << 20
)

func limitBody(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Body != nil {
			limit := int64(maxBodyBytes)
			if r.URL.Path == "/api/v1/challenges/import" {
				limit = maxUploadBytes
			}
			r.Body = http.MaxBytesReader(w, r.Body, limit)
		}
		next.ServeHTTP(w, r)
	})
}
