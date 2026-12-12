#!/usr/bin/env bash
set -euo pipefail
source "$(dirname "$0")/lib.sh"

if ! vm_exists; then
  warn "VM ${VM_NAME} does not exist"
  exit 0
fi
info "Stopping ${VM_NAME}..."
limactl stop "$VM_NAME" --tty=false
ok "Stopped. Start again with pnpm infra:start"
