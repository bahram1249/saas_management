#!/usr/bin/env bash
# Real domain-ownership E2E: create a claim through the API, publish its TXT
# record in local CoreDNS, verify through the API, then clean up.
set -euo pipefail
source "$(dirname "$0")/lib.sh"

DNS_PORT="${ABARHOST_DNS_PORT:-1053}"
ZONE_FILE="${REPO_ROOT}/infrastructure/docker/coredns/zones/db.abarhost.test"
COOKIE="$(mktemp)"
DOMAIN_ID=""
DOMAIN_NAME=""

cleanup() {
  if [[ -n "$DOMAIN_ID" ]]; then
    curl -sS -X DELETE "${API_URL}/api/workspaces/${WORKSPACE_ID}/domains/${DOMAIN_ID}" \
      -H 'Origin: http://localhost:3000' -b "$COOKIE" >/dev/null 2>&1 || true
  fi
  if [[ -n "$DOMAIN_NAME" && -f "$ZONE_FILE" ]]; then
    python3 -c 'import pathlib,sys; p=pathlib.Path(sys.argv[1]); p.write_text("\n".join(line for line in p.read_text().splitlines() if f"_abarhost.{sys.argv[2]}" not in line) + "\n")' "$ZONE_FILE" "$DOMAIN_NAME" 2>/dev/null || true
  fi
  rm -f "$COOKIE"
}
trap cleanup EXIT

if ! curl -fsS "${API_URL}/api/health" >/dev/null 2>&1; then
  fail "API is not reachable at ${API_URL}"
  exit 1
fi
if ! docker ps --format '{{.Names}}' | grep -qx abarhost-coredns; then
  fail "CoreDNS is not running. Run: pnpm infra:dns"
  exit 1
fi

info "Logging in as the seeded owner..."
curl -fsS -c "$COOKIE" -X POST "${API_URL}/api/auth/login" \
  -H 'Origin: http://localhost:3000' \
  -H 'Content-Type: application/json' \
  -d '{"email":"owner@abarhost.local","password":"AbarHost!2345"}' >/dev/null

WORKSPACE_ID=$(curl -fsS -b "$COOKIE" "${API_URL}/api/auth/me" | python3 -c 'import json,sys; print(json.load(sys.stdin)["workspaces"][0]["id"])')
DOMAIN_NAME="app-$(date +%s).abarhost.test"

info "Creating domain claim ${DOMAIN_NAME}..."
CREATED=$(curl -fsS -X POST "${API_URL}/api/workspaces/${WORKSPACE_ID}/domains" \
  -H 'Origin: http://localhost:3000' -b "$COOKIE" \
  -H 'Content-Type: application/json' \
  -d "{\"fqdn\":\"${DOMAIN_NAME}\"}")
DOMAIN_ID=$(printf '%s' "$CREATED" | python3 -c 'import json,sys; print(json.load(sys.stdin)["id"])')
TOKEN=$(printf '%s' "$CREATED" | python3 -c 'import json,sys; print(json.load(sys.stdin)["verification"]["value"])')
RECORD=$(printf '%s' "$CREATED" | python3 -c 'import json,sys; print(json.load(sys.stdin)["verification"]["name"])')

info "Publishing TXT ${RECORD} in CoreDNS..."
python3 -c 'import pathlib,re,sys; p=pathlib.Path(sys.argv[1]); t=p.read_text(); m=re.search(r"\((\d+) ", t); assert m, "SOA serial missing"; t=t[:m.start(1)]+str(int(m.group(1))+1)+t[m.end(1):]; p.write_text(t.rstrip()+"\n"+sys.argv[2]+". 60 IN TXT \""+sys.argv[3]+"\"\n")' "$ZONE_FILE" "$RECORD" "$TOKEN"
# Docker Desktop does not reliably propagate host-side zone file notifications
# into the CoreDNS container, so reload it explicitly for this local test.
docker restart abarhost-coredns >/dev/null
sleep 2

info "Waiting for DNS propagation..."
for _ in $(seq 1 20); do
  sleep 1
  ANSWER=$(node -e "const {Resolver}=require('node:dns/promises'); const r=new Resolver(); r.setServers(['127.0.0.1:${DNS_PORT}']); r.resolveTxt('${RECORD}').then(v=>console.log(v.flat().join(''))).catch(()=>process.exit(1))" 2>/dev/null || true)
  if [[ "$ANSWER" == "$TOKEN" ]]; then break; fi
done
if [[ "${ANSWER:-}" != "$TOKEN" ]]; then
  fail "CoreDNS did not return the expected TXT token for ${RECORD}."
  exit 1
fi
ok "TXT record resolves through CoreDNS."

info "Verifying the domain through the API..."
VERIFIED=$(curl -fsS -X POST "${API_URL}/api/workspaces/${WORKSPACE_ID}/domains/${DOMAIN_ID}/verify" \
  -H 'Origin: http://localhost:3000' -b "$COOKIE" -H 'Content-Type: application/json' -d '{}')
python3 - "$VERIFIED" <<'PY'
import json
import sys

domain = json.loads(sys.argv[1])
assert domain["status"] == "VERIFIED", domain
assert domain["verifiedAt"], domain
print("PASS domain ownership verified through real DNS TXT lookup")
PY

info "Checking idempotent re-verification..."
curl -fsS -X POST "${API_URL}/api/workspaces/${WORKSPACE_ID}/domains/${DOMAIN_ID}/verify" \
  -H 'Origin: http://localhost:3000' -b "$COOKIE" -H 'Content-Type: application/json' -d '{}' >/dev/null
ok "Re-verification is idempotent."

info "Deleting the domain claim..."
curl -fsS -X DELETE "${API_URL}/api/workspaces/${WORKSPACE_ID}/domains/${DOMAIN_ID}" \
  -H 'Origin: http://localhost:3000' -b "$COOKIE" >/dev/null
ok "PASS domain claim deleted."
