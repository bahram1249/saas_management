#!/usr/bin/env bash
# Shared helpers for AbarHost macOS local infrastructure.
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
LOCAL_DIR="${REPO_ROOT}/.local"

# Optional machine-local defaults (gitignored). Existing environment variables win.
if [[ -f "${LOCAL_DIR}/infra.env" ]]; then
  while IFS='=' read -r key value; do
    [[ "$key" =~ ^[A-Z][A-Z0-9_]*$ ]] || continue
    value="${value%\"}"
    value="${value#\"}"
    if [[ -z "${!key:-}" ]]; then
      export "$key=$value"
    fi
  done < "${LOCAL_DIR}/infra.env"
fi

VM_NAME="${ABARHOST_RUNTIME_VM:-hosting-runtime}"
VM_CPUS="${ABARHOST_RUNTIME_CPUS:-2}"
VM_MEMORY="${ABARHOST_RUNTIME_MEMORY:-3}"
VM_DISK="${ABARHOST_RUNTIME_DISK:-30}"
API_URL="${API_URL:-http://localhost:4000}"

LIMA_DIR="${REPO_ROOT}/infrastructure/lima"
LIMA_IMAGE_LOCK="${LIMA_DIR}/images.lock"
ARTIFACT_CACHE="${ABARHOST_ARTIFACT_CACHE:-${LOCAL_DIR}/artifacts}"
COMMON_PACKAGES_FILE="${LIMA_DIR}/packages.txt"
DOCKER_IMAGES_FILE="${LIMA_DIR}/docker-images.tsv"

# Populated by resolve_lima_image / validate_lima_image.
LIMA_IMAGE_ABS=""
LIMA_IMAGE_ERROR=""
LIMA_IMAGE_FORMAT=""
LIMA_IMAGE_ARCH=""
LIMA_IMAGE_SIZE_BYTES=""
LIMA_IMAGE_SHA256_ACTUAL=""
LIMA_IMAGE_SHA256_SOURCE=""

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

# ---------------------------------------------------------------------------
# Paths and checksums
# ---------------------------------------------------------------------------

abspath() {
  python3 - "$1" <<'PY'
import os
import sys

print(os.path.abspath(os.path.expanduser(sys.argv[1])))
PY
}

sha256_file() {
  if command -v shasum >/dev/null 2>&1; then
    shasum -a 256 "$1" | awk '{print $1}'
  else
    sha256sum "$1" | awk '{print $1}'
  fi
}

# Prints aarch64, x86_64, or nothing when the filename does not declare an arch.
image_arch_from_name() {
  local name
  name="$(printf '%s' "$(basename "$1")" | tr '[:upper:]' '[:lower:]')"
  case "$name" in
    *arm64*|*aarch64*) printf 'aarch64' ;;
    *amd64*|*x86_64*) printf 'x86_64' ;;
    *) printf '' ;;
  esac
}

host_arch() {
  local arch
  arch="$(uname -m)"
  case "$arch" in
    arm64) printf 'aarch64' ;;
    *) printf '%s' "$arch" ;;
  esac
}

# Ubuntu publishes arm64 packages on ports.ubuntu.com, not archive.ubuntu.com.
default_apt_mirror() {
  case "$(host_arch)" in
    aarch64) printf 'http://ports.ubuntu.com/ubuntu-ports' ;;
    *) printf 'http://archive.ubuntu.com/ubuntu' ;;
  esac
}

# Sets LIMA_IMAGE_ABS when LIMA_IMAGE_PATH (or the artifact cache) resolves.
resolve_lima_image() {
  local candidate=""
  LIMA_IMAGE_ERROR=""

  if [[ -n "${LIMA_IMAGE_PATH:-}" ]]; then
    candidate="$(abspath "$LIMA_IMAGE_PATH")"
    if [[ ! -f "$candidate" ]]; then
      LIMA_IMAGE_ERROR="LIMA_IMAGE_PATH points to a missing file: $candidate"
      return 1
    fi
  else
    for candidate in \
      "${ARTIFACT_CACHE}/images/lima/noble-server-cloudimg-arm64.img" \
      "${LOCAL_DIR}/images/noble-server-cloudimg-arm64.img"; do
      if [[ -f "$candidate" ]]; then
        break
      fi
      candidate=""
    done
    if [[ -z "$candidate" ]]; then
      LIMA_IMAGE_ERROR="LIMA_IMAGE_PATH is not set and no cached Ubuntu arm64 image was found."
      return 1
    fi
  fi

  LIMA_IMAGE_ABS="$candidate"
  return 0
}

# Validates existence, format, architecture and checksum. Prints an actionable report.
validate_lima_image() {
  local path="$1"
  local base fmt arch expected expected_source="" sidecar actual size
  LIMA_IMAGE_VALID=0

  if [[ ! -f "$path" ]]; then
    fail "Image not found: $path"
    fail "Set LIMA_IMAGE_PATH=/absolute/path/to/noble-server-cloudimg-arm64.img"
    return 1
  fi
  if [[ ! -r "$path" ]]; then
    fail "Image is not readable: $path"
    return 1
  fi

  base="$(basename "$path")"
  size="$(stat -f%z "$path" 2>/dev/null || stat -c%s "$path")"
  if (( size < 200 * 1024 * 1024 )); then
    fail "Image is too small to be an Ubuntu cloud image: $path (${size} bytes)"
    return 1
  fi

  if command -v qemu-img >/dev/null 2>&1; then
    fmt="$(qemu-img info --output=json "$path" 2>/dev/null | python3 -c 'import json,sys; print(json.load(sys.stdin).get("format",""))' 2>/dev/null || true)"
  fi
  if [[ -z "$fmt" ]]; then
    local file_out
    file_out="$(file -b "$path" 2>/dev/null || true)"
    case "$file_out" in
      *QCOW2*) fmt="qcow2" ;;
      *"DOS/MBR"*|*"partition 1"*) fmt="raw" ;;
      *) fmt="" ;;
    esac
  fi
  case "$fmt" in
    qcow2|raw) ;;
    *)
      fail "Unsupported or unrecognized image format for $base (detected: ${fmt:-unknown})."
      fail "Lima expects a qcow2 or raw Ubuntu cloud image. Install qemu: brew install qemu"
      return 1
      ;;
  esac

  arch="$(image_arch_from_name "$path")"
  if [[ -z "$arch" ]]; then
    warn "Image filename does not declare an architecture; boot-time check will verify aarch64."
    arch="unknown"
  fi
  if [[ "$arch" != "unknown" && "$arch" != "$(host_arch)" ]]; then
    fail "Image architecture ${arch} does not match host $(host_arch) (${base})."
    return 1
  fi

  actual="$(sha256_file "$path")"
  expected="${LIMA_IMAGE_SHA256:-}"
  if [[ -n "$expected" ]]; then
    expected="${expected#sha256:}"
    expected_source="LIMA_IMAGE_SHA256"
  else
    sidecar="${path}.sha256"
    if [[ -f "$sidecar" ]]; then
      expected="$(awk 'NF {sub(/^sha256:/, "", $1); gsub(/^\*/, "", $1); print $1; exit}' "$sidecar")"
      expected_source="$(basename "$sidecar")"
    elif [[ -f "$LIMA_IMAGE_LOCK" ]] && awk -v digest="$actual" '
      /^[[:space:]]*#/ {next}
      NF {
        value=$1
        sub(/^sha256:/, "", value)
        if (value == digest) found=1
      }
      END {exit(found ? 0 : 1)}
    ' "$LIMA_IMAGE_LOCK"; then
      expected="$actual"
      expected_source="$(basename "$LIMA_IMAGE_LOCK")"
    fi
  fi

  if [[ -n "$expected" && "$actual" != "$expected" ]]; then
    fail "Checksum mismatch for $base"
    fail "  expected: $expected (${expected_source})"
    fail "  actual:   $actual"
    fail "Re-download the image or set LIMA_IMAGE_SHA256 to the trusted digest."
    return 1
  fi

  if [[ -z "$expected" ]]; then
    if [[ "${ABARHOST_ALLOW_UNVERIFIED_IMAGE:-0}" != "1" ]]; then
      fail "No trusted checksum is available for $base."
      fail "Provide ${base}.sha256, set LIMA_IMAGE_SHA256, or add the digest to infrastructure/lima/images.lock."
      fail "To proceed without a checksum (not recommended): ABARHOST_ALLOW_UNVERIFIED_IMAGE=1"
      return 1
    fi
    warn "Proceeding with an unverified image (ABARHOST_ALLOW_UNVERIFIED_IMAGE=1)."
    expected_source="unverified"
  fi

  LIMA_IMAGE_ABS="$path"
  LIMA_IMAGE_FORMAT="$fmt"
  LIMA_IMAGE_ARCH="$arch"
  LIMA_IMAGE_SIZE_BYTES="$size"
  LIMA_IMAGE_SHA256_ACTUAL="$actual"
  LIMA_IMAGE_SHA256_SOURCE="$expected_source"
  LIMA_IMAGE_VALID=1

  ok "Image valid: ${base}"
  printf '  path:   %s\n' "$path"
  printf '  format: %s\n' "$fmt"
  printf '  arch:   %s\n' "$arch"
  printf '  size:   %s\n' "$(du -h "$path" | awk '{print $1}')"
  printf '  sha256: %s (%s)\n' "$actual" "$expected_source"
  return 0
}

# Writes a Lima YAML config for an existing local image.
write_lima_config() {
  local template="$1" out="$2" location="$3" digest="${4:-}"
  python3 - "$template" "$out" "$VM_CPUS" "$VM_MEMORY" "$VM_DISK" "$location" "$digest" <<'PY'
import json
import sys

template, out, cpus, memory, disk, location, digest = sys.argv[1:8]
text = open(template, encoding="utf-8").read()
digest_line = ""
if digest:
    digest_line = "    digest: " + json.dumps(digest)
text = (
    text.replace("__CPUS__", str(cpus))
    .replace("__MEMORY__", str(memory))
    .replace("__DISK__", str(disk))
    .replace("__IMAGE_LOCATION__", json.dumps(location))
    .replace("__DIGEST_LINE__", digest_line)
)
open(out, "w", encoding="utf-8").write(text)
PY
}

# ---------------------------------------------------------------------------
# Proxy and network helpers
# ---------------------------------------------------------------------------

proxy_url() {
  printf '%s' "${ABARHOST_PROXY:-${HTTPS_PROXY:-${https_proxy:-${HTTP_PROXY:-${http_proxy:-}}}}}"
}

no_proxy_list() {
  local value="${ABARHOST_NO_PROXY:-${NO_PROXY:-${no_proxy:-}}}"
  local defaults="localhost,127.0.0.1,::1,host.lima.internal,host.docker.internal"
  if [[ -z "$value" ]]; then
    printf '%s' "$defaults"
  else
    printf '%s,%s' "$defaults" "$value"
  fi
}

http_status() {
  curl -sS -o /dev/null --max-time "${ABARHOST_NETWORK_TIMEOUT:-6}" -w '%{http_code}' "$1" 2>/dev/null || printf '000'
}

# ---------------------------------------------------------------------------
# Lima VM helpers
# ---------------------------------------------------------------------------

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

vm_guest_arch() {
  vm_shell uname -m 2>/dev/null | tr -d '\r'
}

assert_guest_arch() {
  local arch
  arch="$(vm_guest_arch || true)"
  if [[ "$arch" != "aarch64" ]]; then
    fail "Guest architecture is '${arch:-unknown}', expected aarch64."
    fail "The VM image is not compatible with this Apple Silicon host."
    return 1
  fi
  ok "Guest architecture: aarch64"
}

port_in_use() {
  lsof -nP -iTCP:"$1" -sTCP:LISTEN >/dev/null 2>&1
}

# ---------------------------------------------------------------------------
# Artifact cache helpers
# ---------------------------------------------------------------------------

sanitize_image_name() {
  printf '%s' "$1" | tr '/:' '__'
}

docker_image_cache_file() {
  printf '%s/images/arm64/%s.tar' "$ARTIFACT_CACHE" "$(sanitize_image_name "$1")"
}

cache_has_deb() {
  compgen -G "${ARTIFACT_CACHE}/apt/archives/$1*.deb" >/dev/null 2>&1
}

cache_manifest_file() {
  printf '%s/manifest.tsv' "$ARTIFACT_CACHE"
}

record_cache_entry() {
  local component="$1" kind="$2" name="$3" path="$4" digest="$5"
  mkdir -p "$ARTIFACT_CACHE"
  printf '%s\t%s\t%s\t%s\t%s\t%s\n' \
    "$component" "$kind" "$name" "$path" "$digest" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" \
    >> "$(cache_manifest_file)"
}

# True when every image listed for a component is present in the cache.
component_images_cached() {
  local component="$1" image
  [[ -f "$DOCKER_IMAGES_FILE" ]] || return 1
  while IFS=$'\t' read -r image_component image _; do
    [[ -z "$image_component" || "$image_component" == \#* ]] && continue
    [[ "$image_component" != "$component" ]] && continue
    [[ -f "$(docker_image_cache_file "$image")" ]] || return 1
  done < "$DOCKER_IMAGES_FILE"
  return 0
}

component_images_list() {
  local component="$1" image
  [[ -f "$DOCKER_IMAGES_FILE" ]] || return 0
  while IFS=$'\t' read -r image_component image _; do
    [[ -z "$image_component" || "$image_component" == \#* ]] && continue
    [[ "$image_component" != "$component" ]] && continue
    printf '%s %s\n' "$image" "$([[ -f "$(docker_image_cache_file "$image")" ]] && echo cached || echo missing)"
  done < "$DOCKER_IMAGES_FILE"
}
