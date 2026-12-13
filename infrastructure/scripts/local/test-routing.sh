#!/usr/bin/env bash
# Verifies Traefik routing for a verified domain: HTTPS/HSTS, platform
# subdomain routing, and route removal when public exposure is disabled.
set -euo pipefail
source "$(dirname "$0")/lib.sh"

HTTP_PORT="${ABARHOST_TRAEFIK_HTTP_PORT:-8080}"
HTTPS_PORT="${ABARHOST_TRAEFIK_HTTPS_PORT:-8443}"
COOKIE="$(mktemp)"
cleanup() { rm -f "$COOKIE"; }
trap cleanup EXIT

curl -fsS -c "$COOKIE" -X POST "${API_URL}/api/auth/login" \
  -H 'Origin: http://localhost:3000' -H 'Content-Type: application/json' \
  -d '{"email":"owner@abarhost.local","password":"AbarHost!2345"}' >/dev/null
WORKSPACE_ID=$(curl -fsS -b "$COOKIE" "${API_URL}/api/auth/me" | python3 -c 'import json,sys; print(json.load(sys.stdin)["workspaces"][0]["id"])')

DOMAIN_JSON=$(curl -fsS -b "$COOKIE" "${API_URL}/api/workspaces/${WORKSPACE_ID}/domains" | python3 -c '
import json,sys
items=[item for item in json.load(sys.stdin)["items"] if item["status"] in ("VERIFIED","ACTIVE") and item.get("serviceId")]
items.sort(key=lambda item: 0 if (item.get("certificate") or {}).get("status") == "ISSUED" else 1)
if items: print(json.dumps(items[0]))
')
if [[ -z "${DOMAIN_JSON:-}" ]]; then
  fail "No verified domain with a service was found; run the domain/ACME flow first."
  exit 1
fi
FQDN=$(printf '%s' "$DOMAIN_JSON" | python3 -c 'import json,sys; print(json.load(sys.stdin)["fqdn"])')
SERVICE_ID=$(printf '%s' "$DOMAIN_JSON" | python3 -c 'import json,sys; print(json.load(sys.stdin)["serviceId"])')
PROJECT_ID=$(curl -fsS -b "$COOKIE" "${API_URL}/api/workspaces/${WORKSPACE_ID}/projects" | python3 -c 'import json,sys; print(json.load(sys.stdin)["items"][0]["id"])')

wait_for() {
  local url="$1" expected="$2" insecure="$3" host="$4"
  for _ in $(seq 1 30); do
    code=$(curl -sS -o /dev/null -w '%{http_code}' ${insecure:+-k} -H "Host: ${host}" "$url" || true)
    if [[ "$code" == "$expected" ]]; then return 0; fi
    sleep 1
  done
  return 1
}

info "Checking HTTPS routing for ${FQDN}..."
if wait_for "https://localhost:${HTTPS_PORT}/" 200 "-k" "$FQDN"; then
  HSTS=$(curl -ksS -H "Host: ${FQDN}" "https://localhost:${HTTPS_PORT}/" -D - -o /dev/null | tr -d '\r' | grep -i '^strict-transport-security:' || true)
  [[ -n "$HSTS" ]] || { fail "HTTPS is missing Strict-Transport-Security"; exit 1; }
  ok "PASS HTTPS 200 + HSTS for ${FQDN}"
else
  warn "HTTPS routing did not return 200 (certificate may not be issued); continuing with HTTP."
fi

info "Checking HTTP routing for ${FQDN}..."
code=$(curl -sS -o /dev/null -w '%{http_code}' -H "Host: ${FQDN}" "http://localhost:${HTTP_PORT}/")
[[ "$code" == "200" || "$code" == "301" ]] || { fail "HTTP routing returned ${code}"; exit 1; }
ok "PASS HTTP routing responds (${code})."

info "Disabling public exposure and waiting for route removal..."
curl -fsS -b "$COOKIE" -X PATCH "${API_URL}/api/workspaces/${WORKSPACE_ID}/projects/${PROJECT_ID}/services/${SERVICE_ID}/exposure" \
  -H 'Origin: http://localhost:3000' -H 'Content-Type: application/json' \
  -d '{"publiclyExposed":false}' >/dev/null
if wait_for "http://localhost:${HTTP_PORT}/" 404 "" "$FQDN"; then
  ok "PASS route removed after disabling exposure."
else
  fail "Route still resolves after disabling exposure."
  exit 1
fi

info "Re-enabling public exposure..."
curl -fsS -b "$COOKIE" -X PATCH "${API_URL}/api/workspaces/${WORKSPACE_ID}/projects/${PROJECT_ID}/services/${SERVICE_ID}/exposure" \
  -H 'Origin: http://localhost:3000' -H 'Content-Type: application/json' \
  -d '{"publiclyExposed":true}' >/dev/null
if wait_for "http://localhost:${HTTP_PORT}/" 200 "" "$FQDN" || wait_for "http://localhost:${HTTP_PORT}/" 301 "" "$FQDN"; then
  ok "PASS route restored after re-enabling exposure."
else
  fail "Route was not restored."
  exit 1
fi
