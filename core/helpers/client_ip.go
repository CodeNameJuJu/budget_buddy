package helpers

import (
	"net"
	"net/http"
	"strings"
)

// RailwayClientIP sets the request's remote address to the client IP from
// X-Real-IP, which Railway's edge proxy always overwrites with the connecting
// client's address. Other headers such as True-Client-IP pass through the
// proxy unchanged, so they are ignored: trusting them would let a client pick
// its own IP and get around the IP-based rate limits.
func RailwayClientIP(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if ip := net.ParseIP(strings.TrimSpace(r.Header.Get("X-Real-IP"))); ip != nil {
			r.RemoteAddr = ip.String()
		}
		next.ServeHTTP(w, r)
	})
}
