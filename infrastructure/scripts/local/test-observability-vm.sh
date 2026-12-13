#!/usr/bin/env bash
# Verifies Prometheus targets and Loki ingestion on the runtime VM. The VM
# stack is started separately because the repository may live on a volume that
# Docker Desktop cannot bind-mount.
set -euo pipefail
source "$(dirname "$0")/lib.sh"

PROMETHEUS_URL="${PROMETHEUS_URL:-http://localhost:9090}"
LOKI_URL="${LOKI_URL:-http://localhost:3100}"
COOKIE="$(mktemp)"
trap 'rm -f "$COOKIE"' EXIT

curl -fsS -c "$COOKIE" -X POST "${API_URL}/api/auth/login" \
  -H 'Origin: http://localhost:3000' -H 'Content-Type: application/json' \
  -d '{"email":"owner@abarhost.local","password":"AbarHost!2345"}' >/dev/null
WORKSPACE_ID=$(curl -fsS -b "$COOKIE" "${API_URL}/api/auth/me" | python3 -c 'import json,sys; print(json.load(sys.stdin)["workspaces"][0]["id"])')
PROJECT_ID=$(curl -fsS -b "$COOKIE" "${API_URL}/api/workspaces/${WORKSPACE_ID}/projects" | python3 -c 'import json,sys; print(json.load(sys.stdin)["items"][0]["id"])')
SERVICE_ID=$(curl -fsS -b "$COOKIE" "${API_URL}/api/workspaces/${WORKSPACE_ID}/projects/${PROJECT_ID}/services" | python3 -c '
import json,sys
items=json.load(sys.stdin)["items"]
for item in items:
    if item["name"] == "Node Demo": print(item["id"]); break
')
[[ -n "$SERVICE_ID" ]] || { fail "Node Demo service not found"; exit 1; }

info "Checking Prometheus targets..."
python3 - "$PROMETHEUS_URL" <<'PY'
import json
import sys
import urllib.parse
import urllib.request

base = sys.argv[1]
for job in ("abarhost-api", "abarhost-node", "abarhost-loki"):
    params = urllib.parse.urlencode({"query": f'up{{job="{job}"}}'})
    with urllib.request.urlopen(f"{base}/api/v1/query?{params}") as response:
        data = json.load(response)
    result = data["data"]["result"]
    assert result and result[0]["value"][1] == "1", f"{job} target is down: {result}"
print("PASS Prometheus targets: API, node-exporter and Loki")
PY

info "Fetching workload logs and querying Loki through the API..."
curl -fsS -b "$COOKIE" -X POST \
  "${API_URL}/api/workspaces/${WORKSPACE_ID}/projects/${PROJECT_ID}/services/${SERVICE_ID}/logs/fetch" \
  -H 'Origin: http://localhost:3000' -H 'Content-Type: application/json' \
  -d '{"tail":100}' >/dev/null
for _ in $(seq 1 15); do
  RESULT=$(curl -fsS -b "$COOKIE" \
    "${API_URL}/api/workspaces/${WORKSPACE_ID}/projects/${PROJECT_ID}/services/${SERVICE_ID}/logs/loki?query=listening")
  if printf '%s' "$RESULT" | grep -q 'listening on 3000'; then break; fi
  sleep 1
done
printf '%s' "$RESULT" | grep -q 'listening on 3000' || {
  fail "Loki did not return the workload log line: ${RESULT}"
  exit 1
}
ok "PASS Loki returned workload logs through the API"

info "Pushing and querying a direct Loki test line..."
NOW_NS=$(python3 -c 'import time; print(time.time_ns())')
curl -fsS -X POST "${LOKI_URL}/loki/api/v1/push" \
  -H 'Content-Type: application/json' \
  -d "{\"streams\":[{\"stream\":{\"job\":\"abarhost-observability-test\"},\"values\":[[\"${NOW_NS}\",\"loki-e2e-ok\"]]}]}" >/dev/null
sleep 2
NOW_NS="$NOW_NS" LOKI_URL="$LOKI_URL" python3 - <<'PY'
import json
import os
import urllib.parse
import urllib.request

end = int(os.environ["NOW_NS"]) + 5_000_000_000
start = int(os.environ["NOW_NS"]) - 5_000_000_000
params = urllib.parse.urlencode(
    {
        "query": '{job="abarhost-observability-test"}',
        "limit": "10",
        "start": str(start),
        "end": str(end),
    }
)
with urllib.request.urlopen(
    f"{os.environ['LOKI_URL']}/loki/api/v1/query_range?{params}"
) as response:
    data = json.load(response)
lines = [value[1] for stream in data["data"]["result"] for value in stream["values"]]
assert "loki-e2e-ok" in lines, f"Loki did not return the pushed line: {lines}"
print("PASS Loki accepted and returned a pushed log line")
PY

ok "PASS observability and Loki integration verified."
