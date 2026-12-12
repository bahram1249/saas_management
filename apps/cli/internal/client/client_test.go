package client

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestWhoAmIParsesEnvelopeAndAuth(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Authorization") != "Bearer abh_test" {
			t.Errorf("missing bearer token")
		}
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(map[string]any{
			"user":       map[string]any{"id": "u1", "email": "a@example.test", "name": "A"},
			"workspaces": []map[string]any{{"id": "w1", "name": "W", "slug": "w", "role": "OWNER"}},
		})
	}))
	defer server.Close()

	me, err := New(server.URL, "abh_test").WhoAmI()
	if err != nil {
		t.Fatalf("whoami: %v", err)
	}
	if me.User.Email != "a@example.test" || len(me.Workspaces) != 1 {
		t.Fatalf("unexpected response: %+v", me)
	}
}

func TestAPIErrorParsing(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusUnauthorized)
		_ = json.NewEncoder(w).Encode(map[string]any{
			"error": map[string]any{"code": "UNAUTHENTICATED", "message": "Authentication required", "requestId": "r1"},
		})
	}))
	defer server.Close()

	_, err := New(server.URL, "bad").WhoAmI()
	apiErr, ok := err.(*APIError)
	if !ok {
		t.Fatalf("expected APIError, got %T", err)
	}
	if apiErr.Code != "UNAUTHENTICATED" || apiErr.Status != 401 {
		t.Fatalf("unexpected error: %+v", apiErr)
	}
}
