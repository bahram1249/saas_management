#!/usr/bin/env bash
set -euo pipefail
source "$(dirname "$0")/lib.sh"

TOKEN="${ABARHOST_ENROLLMENT_TOKEN:-}"
while [[ $# -gt 0 ]]; do
  case "$1" in
    --token) TOKEN="${2:-}"; shift 2 ;;
    *) fail "Unknown argument: $1"; exit 2 ;;
  esac
done

if [[ -z "$TOKEN" ]]; then
  fail "Usage: pnpm infra:agent:enroll --token <one-time-token>"
  fail "Create a server + enrollment token in Admin → Servers first."
  exit 2
fi
if ! vm_running; then
  fail "VM ${VM_NAME} is not running. Run pnpm infra:setup / pnpm infra:start."
  exit 1
fi
if ! vm_shell bash -lc 'test -x /usr/local/bin/abarhost-agent'; then
  fail "Agent binary is not installed. Run pnpm infra:setup."
  exit 1
fi
if ! vm_shell bash -lc 'mountpoint -q /var/lib/abarhost/volumes'; then
  fail "XFS volume is not mounted. Run pnpm infra:setup."
  exit 1
fi

info "Stopping existing agent (if any)..."
vm_sudo systemctl stop abarhost-agent 2>/dev/null || true

info "Enrolling agent inside ${VM_NAME}..."
printf '%s' "$TOKEN" > "${LOCAL_DIR}/.enrollment-token"
limactl copy "${LOCAL_DIR}/.enrollment-token" "$VM_NAME:/tmp/abarhost-enrollment-token"
rm -f "${LOCAL_DIR}/.enrollment-token"
vm_sudo bash -lc '
  set -euo pipefail
  TOKEN="$(cat /tmp/abarhost-enrollment-token)"
  rm -f /tmp/abarhost-enrollment-token
  /usr/local/bin/abarhost-agent enroll \
    --control-plane http://host.lima.internal:4000 \
    --token "$TOKEN" \
    --state-dir /var/lib/abarhost-agent \
    --hostname hosting-runtime.local
'

vm_sudo systemctl enable abarhost-agent >/dev/null 2>&1 || true
vm_sudo systemctl restart abarhost-agent
sleep 3
if vm_sudo systemctl is-active --quiet abarhost-agent; then
  ok "Agent enrolled and running."
else
  fail "Agent failed to start. Inspect: pnpm infra:logs agent"
  exit 1
fi
