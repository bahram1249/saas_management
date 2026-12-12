#!/usr/bin/env bash
# Cross-cutting security checks that do not require destructive operations.
set -euo pipefail
source "$(dirname "$0")/lib.sh"

check() {
  local label="$1"
  shift
  if "$@" >/dev/null 2>&1; then
    ok "✓ ${label}"
  else
    fail "✗ ${label}"
    return 1
  fi
}

info "Running API integration suites (auth, tenancy, security, domains)..."
pnpm --filter @abarhost/api test >/tmp/abarhost-security-api.log 2>&1 || {
  fail "API test suite failed; see /tmp/abarhost-security-api.log"
  exit 1
}
ok "API integration suites passed."

info "Running agent policy/storage/docker tests..."
(cd apps/agent && go test ./internal/policy ./internal/storage ./internal/docker) || {
  fail "Go agent security tests failed."
  exit 1
}
ok "Go agent security tests passed."

if ! curl -fsS "${API_URL}/api/health" >/dev/null 2>&1; then
  fail "API is not reachable at ${API_URL}"
  exit 1
fi

info "Checking HTTP security headers..."
HEADERS=$(curl -sS -D - -o /dev/null "${API_URL}/api/health")
grep -qi '^x-content-type-options: nosniff' <<< "$HEADERS" || {
  fail "Missing x-content-type-options: nosniff"
  exit 1
}
grep -qi '^x-frame-options:' <<< "$HEADERS" || {
  fail "Missing x-frame-options"
  exit 1
}
if grep -qi '^x-powered-by:' <<< "$HEADERS"; then
  fail "x-powered-by must not be exposed"
  exit 1
fi
ok "Security headers present; server technology hidden."

info "Checking unauthenticated boundaries..."
[[ "$(curl -sS -o /dev/null -w '%{http_code}' "${API_URL}/api/workspaces")" == "401" ]] || {
  fail "Unauthenticated workspace list was not 401"
  exit 1
}
[[ "$(curl -sS -o /dev/null -w '%{http_code}' "${API_URL}/api/agent/operations/next")" == "401" ]] || {
  fail "Unsigned agent operation request was not 401"
  exit 1
}
ok "Unauthenticated workspace and agent requests are rejected."

info "Checking CSRF and CORS..."
COOKIE=$(mktemp)
curl -fsS -c "$COOKIE" -X POST "${API_URL}/api/auth/login" \
  -H 'Origin: http://localhost:3000' -H 'Content-Type: application/json' \
  -d '{"email":"owner@abarhost.local","password":"AbarHost!2345"}' >/dev/null
COOKIE_HEADER=$(awk '/abarhost_session/ {print $6"="$7}' "$COOKIE")

STATUS=$(curl -sS -o /dev/null -w '%{http_code}' -X POST "${API_URL}/api/workspaces" \
  -H "Cookie: ${COOKIE_HEADER}" -H 'Content-Type: application/json' \
  -d '{"name":"CSRF"}')
[[ "$STATUS" == "403" ]] || {
  fail "Cookie mutation without Origin returned ${STATUS}, expected 403"
  exit 1
}

CORS=$(curl -sS -D - -o /dev/null -X OPTIONS "${API_URL}/api/health" \
  -H 'Origin: https://evil.example.test' -H 'Access-Control-Request-Method: GET')
if grep -qi '^access-control-allow-origin:' <<< "$CORS"; then
  fail "Untrusted origin received CORS approval"
  exit 1
fi
rm -f "$COOKIE"
ok "CSRF origin guard and CORS boundary verified."

info "Checking metrics endpoint for tenant/PII leakage..."
METRICS=$(curl -fsS "${API_URL}/api/metrics")
if grep -Eq 'owner@|workspaceId|passwordHash|abarhost_session' <<< "$METRICS"; then
  fail "Metrics output contains sensitive identifiers"
  exit 1
fi
ok "Metrics output contains no tenant or credential identifiers."

ok "PASS security suite (integration, agent policy, headers, auth/CSRF/CORS, metrics)."
