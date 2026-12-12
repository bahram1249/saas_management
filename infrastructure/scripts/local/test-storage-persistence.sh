#!/usr/bin/env bash
# Real XFS + Docker persistence E2E: creates a quota-backed volume, mounts it
# into a container, restarts the VM, then verifies data and quota enforcement.
set -euo pipefail
source "$(dirname "$0")/lib.sh"

VOLUME_ROOT="/var/lib/abarhost/volumes"
VOLUME_PATH="${VOLUME_ROOT}/ws_persist/vol_persist"
CONTAINER="abarhost-persist-e2e"

cleanup() {
  if vm_running; then
    vm_sudo docker rm -f "$CONTAINER" >/dev/null 2>&1 || true
    vm_sudo env ABARHOST_VOLUME_ROOT="$VOLUME_ROOT" ABARHOST_PERSISTENCE_PHASE=cleanup \
      /usr/local/bin/abarhost-storage.test -test.run TestXFSVolumePersistence >/dev/null 2>&1 || true
  fi
}
trap cleanup EXIT

if ! vm_running; then
  fail "Runtime VM is not running. Run pnpm infra:start"
  exit 1
fi
if ! vm_shell bash -lc "mount | grep ' $VOLUME_ROOT ' | grep -q prjquota"; then
  fail "XFS volume is not mounted with prjquota. Run pnpm infra:setup"
  exit 1
fi
if ! vm_sudo docker image inspect redis:7.4-alpine >/dev/null 2>&1; then
  fail "redis:7.4-alpine is not present in the VM."
  fail "Run: pnpm infra:cache:prefetch images core && ABARHOST_SYNC_DOCKER_IMAGES=1 pnpm infra:setup"
  exit 1
fi

info "Building and installing the Linux arm64 storage test..."
(cd apps/agent && CGO_ENABLED=0 GOOS=linux GOARCH=arm64 go test -c ./internal/storage -o "${LOCAL_DIR}/abarhost-storage.test")
limactl copy "${LOCAL_DIR}/abarhost-storage.test" "$VM_NAME:/tmp/abarhost-storage.test"
vm_sudo install -m 0755 /tmp/abarhost-storage.test /usr/local/bin/abarhost-storage.test

info "Phase 1: create XFS volume and write agent marker..."
vm_sudo env ABARHOST_VOLUME_ROOT="$VOLUME_ROOT" ABARHOST_PERSISTENCE_PHASE=prepare \
  /usr/local/bin/abarhost-storage.test -test.run TestXFSVolumePersistence -test.v

info "Mounting the volume into a real container and writing a marker..."
vm_sudo docker rm -f "$CONTAINER" >/dev/null 2>&1 || true
vm_sudo docker run -d --name "$CONTAINER" --network none \
  -v "${VOLUME_PATH}:/data" --entrypoint sh redis:7.4-alpine \
  -c 'echo container-marker > /data/container-marker && sleep 600' >/dev/null
vm_sudo docker exec "$CONTAINER" cat /data/container-marker

info "Restarting ${VM_NAME} to verify persistence..."
limactl stop "$VM_NAME" --tty=false
limactl start "$VM_NAME" --tty=false
wait_for_vm
assert_guest_arch
vm_sudo systemctl start docker

if ! vm_shell bash -lc "mount | grep ' $VOLUME_ROOT ' | grep -q prjquota"; then
  fail "XFS volume did not remount with prjquota after restart."
  exit 1
fi

info "Phase 2: verify markers and quota enforcement after restart..."
vm_sudo env ABARHOST_VOLUME_ROOT="$VOLUME_ROOT" ABARHOST_PERSISTENCE_PHASE=verify \
  /usr/local/bin/abarhost-storage.test -test.run TestXFSVolumePersistence -test.v

ok "PASS volume data and XFS quota survived a container mount and VM restart."
