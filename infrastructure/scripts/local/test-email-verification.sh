#!/usr/bin/env bash
# End-to-end email verification through the real Mailpit SMTP/API transport.
set -euo pipefail
source "$(dirname "$0")/lib.sh"

MAILPIT_URL="${MAILPIT_URL:-http://localhost:8025}"
VERIFY_EMAIL="verify+$(date +%s)@abarhost.local"

if ! curl -fsS "${MAILPIT_URL}/api/v1/messages" >/dev/null 2>&1; then
  fail "Mailpit is not reachable at ${MAILPIT_URL}. Run: pnpm infra:mailpit"
  exit 1
fi
if ! curl -fsS "${API_URL}/api/health" >/dev/null 2>&1; then
  fail "API is not reachable at ${API_URL}"
  exit 1
fi

info "Registering ${VERIFY_EMAIL}..."
curl -fsS -X POST "${API_URL}/api/auth/register" \
  -H 'Origin: http://localhost:3000' \
  -H 'Content-Type: application/json' \
  -d "{\"name\":\"Verify E2E\",\"email\":\"${VERIFY_EMAIL}\",\"password\":\"AbarHost!2345\"}" >/dev/null

found=0
for _ in $(seq 1 20); do
  sleep 0.5
  found=$(python3 - "$MAILPIT_URL" "$VERIFY_EMAIL" <<'PY'
import json
import sys
import urllib.request

base, email = sys.argv[1], sys.argv[2]
with urllib.request.urlopen(f"{base}/api/v1/messages") as response:
    messages = json.load(response).get("messages", [])
print("1" if any(any(addr.get("Address") == email for addr in item.get("To", [])) for item in messages) else "0")
PY
)
  if [[ "$found" == "1" ]]; then break; fi
done
if [[ "${found:-0}" != "1" ]]; then
  fail "Verification email did not arrive in Mailpit."
  exit 1
fi

TOKEN=$(python3 - "$MAILPIT_URL" "$VERIFY_EMAIL" <<'PY'
import json
import re
import sys
import urllib.request

base, email = sys.argv[1], sys.argv[2]
with urllib.request.urlopen(f"{base}/api/v1/messages") as response:
    messages = json.load(response).get("messages", [])
message = next(
    item for item in messages if any(addr.get("Address") == email for addr in item.get("To", []))
)
with urllib.request.urlopen(f"{base}/api/v1/message/{message['ID']}") as response:
    detail = json.load(response)
body = detail.get("HTML", "") + detail.get("Text", "")
assert "تأیید ایمیل" in detail.get("Subject", ""), "expected Persian verification subject"
assert 'dir="rtl"' in body, "expected RTL verification email"
assert 'dir="ltr"' in body, "expected LTR technical link"
assert "/verify-email?token=" in body, "verification link missing"
match = re.search(r"/verify-email\?token=([A-Za-z0-9_-]+)", body)
assert match, "verification token missing"
print(match.group(1))
PY
)

info "Verifying the token through the public API..."
RESPONSE=$(curl -fsS -X POST "${API_URL}/api/auth/verify-email" \
  -H 'Origin: http://localhost:3000' \
  -H 'Content-Type: application/json' \
  -d "{\"token\":\"${TOKEN}\"}")
python3 - "$RESPONSE" <<'PY'
import json
import sys

data = json.loads(sys.argv[1])
assert data["ok"] is True, "verification did not succeed"
print("PASS email verification delivered via Mailpit (fa RTL, LTR link, single-use token)")
PY

REUSE_STATUS=$(curl -sS -o /dev/null -w '%{http_code}' -X POST "${API_URL}/api/auth/verify-email" \
  -H 'Origin: http://localhost:3000' \
  -H 'Content-Type: application/json' \
  -d "{\"token\":\"${TOKEN}\"}")
if [[ "$REUSE_STATUS" != "400" ]]; then
  fail "Expected a reused token to be rejected with 400, got ${REUSE_STATUS}."
  exit 1
fi
ok "Reused verification token rejected."
