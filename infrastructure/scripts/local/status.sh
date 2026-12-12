#!/usr/bin/env bash
set -euo pipefail
source "$(dirname "$0")/lib.sh"

if ! vm_exists; then
  warn "VM ${VM_NAME} does not exist. Run pnpm infra:setup"
  exit 0
fi
limactl list --format '{{.Name}}\t{{.Status}}\t{{.Arch}}\t{{.CPUs}}\t{{.Memory}}\t{{.Disk}}' | grep "^${VM_NAME}" || true
if ! vm_running; then
  exit 0
fi
echo
vm_shell bash -lc '
  echo "docker: $(docker --version 2>/dev/null || echo missing)"
  echo "agent:  $(systemctl is-active abarhost-agent 2>/dev/null || echo not-installed)"
  echo "xfs:    $(mount | grep " /var/lib/abarhost/volumes " || echo not-mounted)"
  echo "quota:  $(xfs_quota -x -c "state -p" /var/lib/abarhost/volumes 2>/dev/null | head -1 || echo unavailable)"
  echo "df:     $(df -h /var/lib/abarhost/volumes 2>/dev/null | tail -1 || true)"
'
echo
if curl -fsS "${API_URL}/api/health" >/dev/null 2>&1; then
  ok "API: reachable"
else
  warn "API: unreachable at ${API_URL}"
fi
