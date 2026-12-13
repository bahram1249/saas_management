#!/usr/bin/env bash
# Verify the control-plane Prometheus scrape, node/Loki targets and Loki
# ingestion end to end.
set -euo pipefail
source "$(dirname "$0")/lib.sh"

PROMETHEUS_URL="${PROMETHEUS_URL:-http://localhost:9090}"

cleanup() {
  docker compose -f "${REPO_ROOT}/infrastructure/docker/compose.dev.yml" --profile observability \
    stop prometheus loki node-exporter >/dev/null 2>&1 || true
}
trap cleanup EXIT

if ! curl -fsS "${API_URL}/api/health" >/dev/null 2>&1; then
  fail "API is not reachable at ${API_URL}"
  exit 1
fi
if ! curl -fsSL "http://127.0.0.1:4000/api/metrics" | grep -q 'abarhost_http_requests_total'; then
  fail "Metrics endpoint is disabled or missing. Set METRICS_ENABLED=true and restart the API."
  exit 1
fi

info "Starting observability profile..."
docker compose -f "${REPO_ROOT}/infrastructure/docker/compose.dev.yml" --profile observability \
  up -d prometheus loki node-exporter >/dev/null

for _ in $(seq 1 30); do
  if curl -fsS "${PROMETHEUS_URL}/-/ready" >/dev/null 2>&1; then break; fi
  sleep 1
done
if ! curl -fsS "${PROMETHEUS_URL}/-/ready" >/dev/null 2>&1; then
  fail "Prometheus did not become ready at ${PROMETHEUS_URL}"
  docker logs abarhost-prometheus 2>&1 | tail -20 >&2 || true
  exit 1
fi

# Generate at least one request after the scrape target is loaded.
curl -fsS "${API_URL}/api/health" >/dev/null
sleep 16

info "Checking scrape targets and control-plane counter..."
python3 - "$PROMETHEUS_URL" <<'PY'
import json
import sys
import urllib.parse
import urllib.request

base = sys.argv[1]


def query(expression: str):
    url = f"{base}/api/v1/query?" + urllib.parse.urlencode({"query": expression})
    with urllib.request.urlopen(url) as response:
        data = json.load(response)
    assert data["status"] == "success", data
    return data["data"]["result"]


for job in ("abarhost-api", "abarhost-node", "abarhost-loki"):
    up = query(f'up{{job="{job}"}}')
    assert up, f"Prometheus has no {job} target"
    assert up[0]["value"][1] == "1", f"{job} target is not up: {up}"

counter = query('abarhost_http_requests_total')
assert counter, "abarhost_http_requests_total was not scraped"
labels = counter[0].get("metric", {})
assert "workspace" not in json.dumps(labels).lower(), "unexpected tenant label"
print("PASS Prometheus scrapes API, node-exporter and Loki targets")
PY

info "Pushing and querying a Loki log line..."
NOW_NS=$(python3 -c 'import time; print(time.time_ns())')
curl -fsS -X POST "http://localhost:3100/loki/api/v1/push" \
  -H 'Content-Type: application/json' \
  -d "{\"streams\":[{\"stream\":{\"job\":\"abarhost-observability-test\"},\"values\":[[\"${NOW_NS}\",\"loki-e2e-ok\"]]}]}" >/dev/null
sleep 2
NOW_NS="$NOW_NS" python3 - <<'PY'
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
with urllib.request.urlopen(f"http://localhost:3100/loki/api/v1/query_range?{params}") as response:
    data = json.load(response)
lines = [value[1] for stream in data["data"]["result"] for value in stream["values"]]
assert "loki-e2e-ok" in lines, f"Loki did not return the pushed line: {lines}"
print("PASS Loki accepted and returned a pushed log line")
PY

ok "PASS observability scrape and Loki ingestion verified at ${PROMETHEUS_URL}."
