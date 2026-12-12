#!/usr/bin/env bash
set -euo pipefail
source "$(dirname "$0")/lib.sh"

if ! vm_exists; then
  fail "VM ${VM_NAME} does not exist. Run pnpm infra:setup"
  exit 1
fi
if ! vm_running; then
  info "Starting ${VM_NAME}..."
  limactl start "$VM_NAME" --tty=false
else
  ok "${VM_NAME} already running"
fi
wait_for_vm

vm_sudo systemctl start abarhost-agent 2>/dev/null || warn "Agent not enrolled yet; run pnpm infra:agent:enroll --token ..."
vm_shell bash -lc 'mountpoint -q /var/lib/abarhost/volumes && echo "XFS volume: mounted" || echo "XFS volume: NOT mounted"'
