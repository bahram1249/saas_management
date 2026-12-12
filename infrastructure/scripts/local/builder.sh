#!/usr/bin/env bash
# Control the optional builder VM. It shares the runtime's verified base image
# and LIMA_HOME, but uses its own disk/RAM budget.
set -euo pipefail
source "$(dirname "$0")/lib.sh"

VM_NAME="${ABARHOST_BUILDER_VM:-hosting-builder}"
action="${1:-status}"

case "$action" in
  start)
    if ! vm_exists; then
      fail "Builder VM ${VM_NAME} does not exist. Run pnpm infra:builder:setup"
      exit 1
    fi
    if ! vm_running; then
      limactl start "$VM_NAME" --tty=false
    fi
    wait_for_vm
    assert_guest_arch
    vm_sudo docker info >/dev/null 2>&1 || {
      fail "Docker is not ready in ${VM_NAME}; run pnpm infra:builder:setup"
      exit 1
    }
    ok "Builder VM ready: ${VM_NAME}"
    ;;
  stop)
    if ! vm_exists; then
      warn "Builder VM ${VM_NAME} does not exist"
      exit 0
    fi
    limactl stop "$VM_NAME" --tty=false
    ok "Builder VM stopped: ${VM_NAME}"
    ;;
  status)
    if ! vm_exists; then
      warn "Builder VM ${VM_NAME} does not exist; run pnpm infra:builder:setup"
      exit 0
    fi
    limactl list --format '{{.Name}} {{.Status}} {{.Arch}} {{.CPUs}} {{.Memory}} {{.Disk}}' | grep "^${VM_NAME}" || true
    if vm_running; then
      vm_sudo docker buildx version 2>/dev/null || true
    fi
    ;;
  logs)
    if ! vm_running; then
      fail "Builder VM is not running"
      exit 1
    fi
    vm_sudo journalctl -u docker.service -n 100 --no-pager
    ;;
  *)
    fail "Usage: pnpm infra:builder:<start|stop|status|logs>"
    exit 2
    ;;
esac
