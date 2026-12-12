#!/usr/bin/env bash
set -euo pipefail
source "$(dirname "$0")/lib.sh"

PASS=0
WARN=0
FAIL=0
pass() { ok "✓ $*"; PASS=$((PASS + 1)); }
warnr() { warn "! $*"; WARN=$((WARN + 1)); }
failr() { fail "✗ $*"; FAIL=$((FAIL + 1)); }
section() { printf '\n\033[1m%s\033[0m\n' "$*"; }

section "Host"
printf 'host: %s %s\n' "$(uname -s)" "$(uname -m)"
if [[ "$(uname -m)" == "arm64" ]]; then
  pass "Apple Silicon (arm64)"
else
  failr "Expected Apple Silicon (arm64); the local Lima profile targets arm64."
fi

mem_gb=$(( $(sysctl -n hw.memsize) / 1024 / 1024 / 1024 ))
printf 'RAM:  %s GB\n' "$mem_gb"
if (( mem_gb < 8 )); then
  failr "8 GB RAM is the minimum for the runtime VM. Stop other workloads."
else
  pass "RAM budget (${mem_gb} GB)"
fi

avail_kb=$(df -k "$REPO_ROOT" | awk 'NR==2 {print $4}')
avail_gb=$(( avail_kb / 1024 / 1024 ))
printf 'disk: %s GB free under %s\n' "$avail_gb" "$REPO_ROOT"
if (( avail_gb < 20 )); then
  failr "At least 20 GB free disk is required for the runtime VM."
else
  pass "Disk budget (${avail_gb} GB)"
fi

for pair in \
  "limactl:brew install lima" \
  "qemu-img:brew install qemu" \
  "python3:Xcode command line tools" \
  "docker:Docker Desktop" \
  "node:brew install node" \
  "pnpm:corepack enable" \
  "go:brew install go" \
  "curl:macOS provides curl"; do
  cmd="${pair%%:*}"
  hint="${pair#*:}"
  if command -v "$cmd" >/dev/null 2>&1; then
    pass "$cmd"
  else
    failr "$cmd — $hint"
  fi
done

section "Offline VM image (LIMA_IMAGE_PATH)"
if resolve_lima_image; then
  if validate_lima_image "$LIMA_IMAGE_ABS"; then
    PASS=$((PASS + 1))
  else
    FAIL=$((FAIL + 1))
  fi
else
  failr "$LIMA_IMAGE_ERROR"
  printf '  export LIMA_IMAGE_PATH=/absolute/path/to/noble-server-cloudimg-arm64.img\n'
  printf '  pnpm infra:cache:import lima-image <path>\n'
  printf '  Optional remote fallback: ABARHOST_ALLOW_REMOTE_IMAGE=1 pnpm infra:setup\n'
fi
if [[ -n "$(proxy_url)" ]]; then
  printf 'proxy: %s (NO_PROXY=%s)\n' "$(proxy_url)" "$(no_proxy_list)"
else
  printf 'proxy: not configured (set HTTPS_PROXY or ABARHOST_PROXY if required)\n'
fi

section "Lima VM"
if vm_exists; then
  pass "VM ${VM_NAME} exists: $(limactl list --format '{{.Name}} {{.Status}}' | grep "^${VM_NAME} " || true)"
  if vm_running; then
    guest_arch="$(vm_guest_arch || true)"
    if [[ "$guest_arch" == "aarch64" ]]; then
      pass "Guest architecture aarch64"
    else
      failr "Guest architecture '${guest_arch:-unknown}' (expected aarch64)"
    fi
    if vm_sudo docker info >/dev/null 2>&1; then
      pass "Docker daemon in VM: $(vm_sudo docker version --format '{{.Server.Version}}' 2>/dev/null | tr -d '\r')"
    else
      warnr "Docker is not ready in the VM; run pnpm infra:setup"
    fi
    if vm_shell bash -lc "mount | grep ' /var/lib/abarhost/volumes ' | grep -q prjquota" 2>/dev/null; then
      pass "XFS mounted with prjquota"
      vm_shell bash -lc 'xfs_quota -x -c "state -p" /var/lib/abarhost/volumes 2>/dev/null | head -1' || true
    else
      warnr "XFS prjquota mount is not active; run pnpm infra:setup"
    fi
    if vm_shell systemctl is-active --quiet abarhost-agent 2>/dev/null; then
      pass "abarhost-agent active"
    else
      warnr "abarhost-agent not active (enroll with pnpm infra:agent:enroll --token ...)"
    fi
  else
    warnr "VM is stopped; run pnpm infra:start"
  fi
else
  warnr "VM ${VM_NAME} not found; run pnpm infra:setup"
fi

section "Offline artifact cache"
printf 'cache: %s\n' "$ARTIFACT_CACHE"
if [[ -d "${ARTIFACT_CACHE}/apt/archives" ]] && compgen -G "${ARTIFACT_CACHE}/apt/archives/*.deb" >/dev/null; then
  apt_count=$(find "${ARTIFACT_CACHE}/apt/archives" -name '*.deb' | wc -l | tr -d ' ')
  pass "APT packages (${apt_count} .deb, $(du -sh "${ARTIFACT_CACHE}/apt" | awk '{print $1}'))"
  for package in xfsprogs docker.io docker-buildx; do
    if cache_has_deb "$package"; then
      pass "APT: ${package} cached"
    else
      warnr "APT: ${package} missing (pnpm infra:cache:prefetch apt)"
    fi
  done
else
  warnr "APT cache missing (pnpm infra:cache:prefetch apt)"
fi

for profile in core notifications dns observability backup build; do
  if component_images_cached "$profile"; then
    pass "ARM64 images: ${profile}"
  else
    warnr "ARM64 images missing for '${profile}' (pnpm infra:cache:prefetch images ${profile})"
  fi
done

if [[ -n "$(cd "$REPO_ROOT" && pnpm store path 2>/dev/null | tail -1 || true)" ]]; then
  pass "pnpm store available ($(cd "$REPO_ROOT" && pnpm store path 2>/dev/null | tail -1))"
else
  warnr "pnpm store unavailable (pnpm infra:cache:prefetch pnpm)"
fi

section "Network dependencies (optional when caches are complete)"
mirror="${ABARHOST_APT_MIRROR:-$(default_apt_mirror)}"
probe() {
  local label="$1" url="$2" expected="$3" code
  code="$(http_status "$url")"
  if [[ "$expected" == *"$code"* ]]; then
    pass "${label}: ${code}"
  else
    warnr "${label}: ${code} (${url})"
  fi
}
probe "Ubuntu APT mirror" "${mirror}/dists/noble/Release" "200"
probe "Ubuntu cloud images" "https://cloud-images.ubuntu.com/noble/current/SHA256SUMS" "200"
probe "Docker Hub registry" "https://registry-1.docker.io/v2/" "200 401"
probe "npm registry" "https://registry.npmjs.org/pnpm/latest" "200"
probe "GitHub" "https://github.com" "200"

section "Host services"
for port in 3000 3101 4000 8025; do
  if port_in_use "$port"; then pass "port ${port} in use"; else warnr "port ${port} free"; fi
done
if curl -fsS "${API_URL}/api/health" >/dev/null 2>&1; then
  pass "API health at ${API_URL}"
else
  warnr "API unreachable at ${API_URL}; run pnpm dev"
fi
if command -v docker >/dev/null 2>&1 && docker info >/dev/null 2>&1; then
  pass "Docker Desktop daemon"
  docker ps --format '  {{.Names}} {{.Status}}' 2>/dev/null | head -10 || true
else
  warnr "Docker Desktop daemon not running; host artifact prefetch and dev services are unavailable."
fi

section "Result"
printf 'passed: %s  warnings: %s  failures: %s\n' "$PASS" "$WARN" "$FAIL"
if (( FAIL > 0 )); then
  fail "Doctor found ${FAIL} blocking issue(s). See the actions above."
  exit 1
fi
ok "Doctor complete."
echo
echo "Offline workflow:"
echo "  pnpm infra:cache:prefetch all     # when network is available"
echo "  ABARHOST_OFFLINE=1 pnpm infra:setup"
echo "  pnpm test:e2e:storage"
