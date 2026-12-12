#!/usr/bin/env bash
set -euo pipefail
source "$(dirname "$0")/lib.sh"

if ! vm_running; then
  fail "Runtime VM is not running. Run pnpm infra:start"
  exit 1
fi
if ! vm_shell bash -lc 'mountpoint -q /var/lib/abarhost/volumes'; then
  fail "XFS volume is not mounted. Run pnpm infra:setup"
  exit 1
fi

info "Building Linux arm64 storage test..."
(cd apps/agent && GOOS=linux GOARCH=arm64 go test -c ./internal/storage -o "${LOCAL_DIR}/abarhost-storage.test")
limactl copy "${LOCAL_DIR}/abarhost-storage.test" "$VM_NAME:/tmp/abarhost-storage.test"
vm_sudo install -m 0755 /tmp/abarhost-storage.test /usr/local/bin/abarhost-storage.test

info "Running real XFS project-quota tests inside ${VM_NAME}..."
vm_sudo env ABARHOST_VOLUME_ROOT=/var/lib/abarhost/volumes \
  /usr/local/bin/abarhost-storage.test -test.run 'TestXFSProjectQuota|TestRejectsTraversal' -test.v
