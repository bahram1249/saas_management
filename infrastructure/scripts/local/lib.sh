#!/usr/bin/env bash
# Shared helpers for AbarHost macOS local infrastructure.
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
VM_NAME="${ABARHOST_RUNTIME_VM:-hosting-runtime}"
VM_CPUS="${ABARHOST_RUNTIME_CPUS:-2}"
VM_MEMORY="${ABARHOST_RUNTIME_MEMORY:-3}"
VM_DISK="${ABARHOST_RUNTIME_DISK:-30}"
LOCAL_DIR="${REPO_ROOT}/.local"
API_URL="${API_URL:-http://localhost:4000}"

color() { printf "\033[%sm%s\033[0m\n" "$1" "$2"; }
info() { color "36" "$*"; }
ok() { color "32" "$*"; }
warn() { color "33" "$*"; }
fail() { color "31" "$*" >&2; }

require_command() {
  if ! command -v "$1" >/dev/null 2>&1; then
    fail "Missing required command: $1"
    fail "$2"
    exit 1
  fi
}

vm_exists() {
  limactl list --format '{{.Name}}' 2>/dev/null | grep -qx "$VM_NAME"
}

vm_running() {
  vm_exists && limactl list --format '{{.Name}} {{.Status}}' 2>/dev/null | grep -q "^${VM_NAME} Running"
}

vm_shell() {
  limactl shell "$VM_NAME" -- "$@"
}

vm_sudo() {
  limactl shell "$VM_NAME" -- sudo "$@"
}

wait_for_vm() {
  local attempts=60
  for _ in $(seq 1 "$attempts"); do
    if vm_running; then
      return 0
    fi
    sleep 2
  done
  fail "VM ${VM_NAME} did not become running"
  return 1
}

port_in_use() {
  lsof -nP -iTCP:"$1" -sTCP:LISTEN >/dev/null 2>&1
}
