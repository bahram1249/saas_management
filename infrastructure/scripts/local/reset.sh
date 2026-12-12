#!/usr/bin/env bash
set -euo pipefail
source "$(dirname "$0")/lib.sh"

if [[ "${ABARHOST_LOCAL_RESET:-}" != "1" ]]; then
  fail "Refusing to reset without ABARHOST_LOCAL_RESET=1."
  fail "This deletes only the local Lima VM ${VM_NAME} and its data."
  exit 2
fi
if [[ "$API_URL" == *"prod"* || "$API_URL" == *"abarhost.ir"* ]]; then
  fail "Refusing reset against what looks like a production API URL: ${API_URL}"
  exit 2
fi
if ! vm_exists; then
  warn "VM ${VM_NAME} does not exist"
  exit 0
fi
printf 'Type the VM name (%s) to confirm destructive reset: ' "$VM_NAME"
read -r confirmation
if [[ "$confirmation" != "$VM_NAME" ]]; then
  fail "Confirmation mismatch; nothing deleted."
  exit 2
fi
limactl stop "$VM_NAME" --tty=false 2>/dev/null || true
limactl delete "$VM_NAME" --force
rm -f "${LOCAL_DIR}/abarhost-agent-linux-arm64" "${LOCAL_DIR}/abarhost-storage.test"
ok "Local runtime VM deleted. Host database and source unchanged."
