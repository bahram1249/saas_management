#!/usr/bin/env bash
set -euo pipefail
source "$(dirname "$0")/lib.sh"

info "AbarHost macOS infrastructure doctor"
printf 'host: %s %s\n' "$(uname -s)" "$(uname -m)"
if [[ "$(uname -m)" != "arm64" ]]; then
  warn "Expected Apple Silicon (arm64); other architectures are not supported for the local Lima profile."
fi

mem_gb=$(( $(sysctl -n hw.memsize) / 1024 / 1024 / 1024 ))
info "RAM: ${mem_gb} GB"
if (( mem_gb < 8 )); then
  warn "8 GB is the minimum for the local runtime VM. Stop other workloads."
fi
avail_kb=$(df -k "$REPO_ROOT" | awk 'NR==2 {print $4}')
avail_gb=$(( avail_kb / 1024 / 1024 ))
info "Free disk: ${avail_gb} GB"
if (( avail_gb < 20 )); then
  fail "At least 20 GB free disk is required for the runtime VM."
  exit 1
fi

for pair in \
  "limactl:brew install lima" \
  "docker:Docker Desktop" \
  "node:brew install node" \
  "pnpm:corepack enable" \
  "go:brew install go"; do
  cmd="${pair%%:*}"
  hint="${pair#*:}"
  if command -v "$cmd" >/dev/null 2>&1; then
    ok "✓ $cmd"
  else
    fail "✗ $cmd — $hint"
  fi
done

if vm_exists; then
  status=$(limactl list --format '{{.Name}} {{.Status}}' | grep "^${VM_NAME} " || true)
  ok "VM: ${status}"
  if vm_running; then
    mount_state=$(vm_shell bash -lc "mountpoint -q /var/lib/abarhost/volumes && mount | awk '/abarhost\\/volumes/ {print \$5}' || echo missing" 2>/dev/null || echo unreachable)
    printf 'xfs mount: %s\n' "$mount_state"
    if vm_shell bash -lc "mount | grep -q ' /var/lib/abarhost/volumes xfs ' && mount | grep ' /var/lib/abarhost/volumes ' | grep -q prjquota" 2>/dev/null; then
      ok "✓ XFS project quotas mounted"
    else
      warn "XFS volume mount/prjquota not active; run pnpm infra:setup"
    fi
    if vm_shell systemctl is-active --quiet abarhost-agent 2>/dev/null; then
      ok "✓ abarhost-agent active"
    else
      warn "abarhost-agent not active (enroll with pnpm infra:agent:enroll --token ...)"
    fi
  fi
else
  warn "VM ${VM_NAME} not found; run pnpm infra:setup"
fi

for port in 3000 3101 4000; do
  if port_in_use "$port"; then ok "port ${port} in use (expected for dev)"; else warn "port ${port} free"; fi
done

if curl -fsS "${API_URL}/api/health" >/dev/null 2>&1; then
  ok "✓ API health ok at ${API_URL}"
else
  warn "API not reachable at ${API_URL}; run pnpm dev"
fi

info "Docker (host) containers:"
docker ps --format '  {{.Names}} {{.Status}}' 2>/dev/null | head -10 || true
info "Doctor complete."
