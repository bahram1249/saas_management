#!/usr/bin/env bash
# Verify the control-plane Prometheus scrape end to end.
set -euo pipefail
source "$(dirname "$0")/lib.sh"

PROMETHEUS_URL="${PROMETHEUS_URL:-http://localhost:9090}"

cleanup() {
  docker compose -f "${REPO_ROOT}/infrastructure/docker/compose.dev.yml" --profile observability \
    stop prometheus >/dev/null 2>&1 || true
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

info "Starting Prometheus profile..."
docker compose -f "${REPO_ROOT}/infrastructure/docker/compose.dev.yml" --profile observability \
  up -d prometheus >/dev/null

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

info "Checking the scrape target and control-plane counter..."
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


up = query('up{job="abarhost-api"}')
assert up, "Prometheus has no abarhost-api target"
assert up[0]["value"][1] == "1", f"target is not up: {up}"

counter = query('abarhost_http_requests_total')
assert counter, "abarhost_http_requests_total was not scraped"
labels = counter[0].get("metric", {})
assert "workspace" not in json.dumps(labels).lower(), "unexpected tenant label"
print("PASS Prometheus scrapes /api/metrics (target up, control-plane counter present)")
PY

ok "PASS observability scrape verified at ${PROMETHEUS_URL}."
