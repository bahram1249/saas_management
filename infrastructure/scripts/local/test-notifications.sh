#!/usr/bin/env bash
set -euo pipefail
source "$(dirname "$0")/lib.sh"

MAILPIT_URL="${MAILPIT_URL:-http://localhost:8025}"
EMAIL="${ABARHOST_TEST_EMAIL:-owner@abarhost.local}"

if ! curl -fsS "${MAILPIT_URL}/api/v1/messages" >/dev/null 2>&1; then
  fail "Mailpit is not reachable at ${MAILPIT_URL}. Run: docker compose -f infrastructure/docker/compose.dev.yml --profile notifications up -d mailpit"
  exit 1
fi
if ! curl -fsS "${API_URL}/api/health" >/dev/null 2>&1; then
  fail "API is not reachable at ${API_URL}"
  exit 1
fi

before=$(curl -fsS "${MAILPIT_URL}/api/v1/messages" | python3 -c 'import json,sys;print(json.load(sys.stdin).get("total",0))')
info "Sending password reset for ${EMAIL}..."
curl -fsS -X POST "${API_URL}/api/auth/forgot-password" \
  -H 'Origin: http://localhost:3000' \
  -H 'Content-Type: application/json' \
  -d "{\"email\":\"${EMAIL}\"}" >/dev/null

for _ in $(seq 1 20); do
  sleep 0.5
  total=$(curl -fsS "${MAILPIT_URL}/api/v1/messages" | python3 -c 'import json,sys;print(json.load(sys.stdin).get("total",0))')
  if (( total > before )); then break; fi
done
if (( total <= before )); then
  fail "No new email arrived in Mailpit."
  exit 1
fi

python3 - "$MAILPIT_URL" "$EMAIL" <<'PY'
import html
import json
import sys
import urllib.request

base, email = sys.argv[1], sys.argv[2]
with urllib.request.urlopen(f"{base}/api/v1/messages") as response:
    messages = json.load(response).get("messages", [])
message = next(
    (item for item in messages if any(addr.get("Address") == email for addr in item.get("To", []))),
    None,
)
assert message is not None, "expected email not found"
with urllib.request.urlopen(f"{base}/api/v1/message/{message['ID']}") as response:
    detail = json.load(response)
body = detail.get("HTML", "")
text = detail.get("Text", "")
assert "بازیابی گذرواژه" in (detail.get("Subject", "") + body), "expected Persian reset subject"
assert 'dir="rtl"' in body, "expected RTL email HTML"
assert 'dir="ltr"' in body, "expected LTR technical URL"
assert "/reset-password?token=" in body, "expected reset link"
assert "30" in text or "۳۰" in text, "expected expiry notice"
print("PASS password-reset email delivered via Mailpit (fa RTL, LTR link)")
PY
