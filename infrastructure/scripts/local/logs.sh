#!/usr/bin/env bash
set -euo pipefail
source "$(dirname "$0")/lib.sh"

service="${1:-agent}"
if ! vm_running; then
  fail "VM ${VM_NAME} is not running"
  exit 1
fi
case "$service" in
  agent)
    vm_sudo journalctl -u abarhost-agent -f --no-pager
    ;;
  docker)
    vm_shell bash -lc 'sudo journalctl -u docker -f --no-pager'
    ;;
  system)
    vm_shell bash -lc 'sudo dmesg -w'
    ;;
  *)
    fail "Unknown logs target: $service (agent|docker|system)"
    exit 2
    ;;
esac
