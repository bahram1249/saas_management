#!/usr/bin/env bash
# Reusable offline artifact cache for the local AbarHost infrastructure.
set -euo pipefail
source "$(dirname "$0")/lib.sh"

usage() {
  cat <<'EOF'
Usage: pnpm infra:cache <command> [args]

Commands:
  status [profile]              Show cached/missing artifacts.
  prefetch apt                  Download APT packages + indexes for offline VM installs.
  prefetch images [profile]     Pull ARM64 images and save them as docker-load tarballs.
  prefetch pnpm                 Populate the pnpm store for offline installs.
  prefetch all                  apt + core images + pnpm.
  import lima-image <path>      Validate an Ubuntu cloud image and copy it into the cache.
  fetch lima-image [url]        Resumable download into the cache, then verify the checksum.
  import image <tar>            docker load a previously exported image archive.
  verify                        Verify cached image archives and the Lima image checksum.

Profiles: core, notifications, dns, observability, backup, build.
Cache directory: ${ABARHOST_ARTIFACT_CACHE:-<repo>/.local/artifacts}
EOF
}

ensure_docker() {
  require_command docker "Install/start Docker Desktop for host artifact prefetching."
  if ! docker info >/dev/null 2>&1; then
    fail "Docker Desktop is not running; start it to prefetch container images."
    exit 1
  fi
}

docker_platform() {
  printf 'linux/arm64'
}

prefetch_apt() {
  ensure_docker
  local mirror="${ABARHOST_APT_MIRROR:-$(default_apt_mirror)}"
  local image="${ABARHOST_CACHE_UBUNTU_IMAGE:-ubuntu:24.04}"
  local packages
  packages="$(grep -vE '^[[:space:]]*(#|$)' "$COMMON_PACKAGES_FILE" | tr -d '\r' | paste -sd' ' -)"

  mkdir -p "${ARTIFACT_CACHE}/apt/lists" "${ARTIFACT_CACHE}/apt/archives"
  # Keep previously downloaded .deb files; retries only fetch what is missing.
  rm -f "${ARTIFACT_CACHE}"/apt/lists/*

  info "Prefetching APT packages from ${mirror} (${image})..."
  docker pull --platform "$(docker_platform)" "$image" >/dev/null
  docker run --rm --platform "$(docker_platform)" \
    -e MIRROR="$mirror" \
    -e PACKAGES="$packages" \
    -v "${ARTIFACT_CACHE}/apt:/out" \
    "$image" bash -eu -c '
      export DEBIAN_FRONTEND=noninteractive
      if [[ -f /etc/apt/sources.list.d/ubuntu.sources ]]; then
        sed -i "s|^URIs: .*|URIs: ${MIRROR}|" /etc/apt/sources.list.d/ubuntu.sources
      elif [[ -f /etc/apt/sources.list ]]; then
        sed -i "s|^deb .*|deb ${MIRROR} noble main universe|" /etc/apt/sources.list
      fi
      apt-get -o Acquire::Retries=5 update -qq
      downloaded=0
      for attempt in 1 2 3 4; do
        # shellcheck disable=SC2086
        if apt-get -o Acquire::Retries=5 install -y -qq --download-only --reinstall --no-install-recommends $PACKAGES; then
          downloaded=1
          break
        fi
        echo "APT download attempt ${attempt} failed; retrying..." >&2
        sleep 3
      done
      if [[ "$downloaded" != "1" ]]; then
        echo "APT download failed after retries." >&2
        exit 1
      fi
      mkdir -p /out/lists /out/archives
      find /var/lib/apt/lists -maxdepth 1 -type f -exec cp {} /out/lists/ \;
      cp /var/cache/apt/archives/*.deb /out/archives/
      # shellcheck disable=SC2086
      apt-cache policy $PACKAGES > /out/packages.txt 2>/dev/null || true
    '

  local count
  count=$(find "${ARTIFACT_CACHE}/apt/archives" -maxdepth 1 -name '*.deb' | wc -l | tr -d ' ')
  if [[ "$count" == "0" ]]; then
    fail "APT prefetch produced no packages."
    exit 1
  fi
  record_cache_entry apt apt-cache "$packages" "${ARTIFACT_CACHE}/apt" "$(sha256_file "${ARTIFACT_CACHE}/apt/packages.txt")"
  ok "APT cache ready: ${count} packages, $(du -sh "${ARTIFACT_CACHE}/apt" | awk '{print $1}')."
}

prefetch_images() {
  ensure_docker
  local profile="${1:-core}"
  local failed=0 count=0 component image purpose

  if [[ ! -f "$DOCKER_IMAGES_FILE" ]]; then
    fail "Missing image list: $DOCKER_IMAGES_FILE"
    exit 1
  fi
  mkdir -p "${ARTIFACT_CACHE}/images/arm64"

  while IFS=$'\t' read -r component image purpose; do
    [[ -z "$component" || "$component" == \#* ]] && continue
    if [[ "$profile" != "all" && "$component" != "$profile" ]]; then
      continue
    fi
    info "Prefetching ${image} (${component})..."
    if ! docker pull --platform "$(docker_platform)" "$image"; then
      fail "Failed to pull ${image}"
      failed=$((failed + 1))
      continue
    fi
    local archive digest
    archive="$(docker_image_cache_file "$image")"
    if ! docker save "$image" -o "$archive"; then
      fail "Failed to save ${image}"
      failed=$((failed + 1))
      continue
    fi
    digest="$(docker image inspect --format '{{.Id}}' "$image" 2>/dev/null || true)"
    record_cache_entry "$component" docker-image "$image" "$archive" "$digest"
    count=$((count + 1))
  done < "$DOCKER_IMAGES_FILE"

  if (( count == 0 && failed == 0 )); then
    warn "No images matched profile '${profile}'."
  fi
  if (( failed > 0 )); then
    fail "${failed} image(s) failed to prefetch; the rest were cached."
    return 1
  fi
  ok "Docker image cache ready for profile '${profile}': ${count} image(s)."
}

prefetch_pnpm() {
  require_command pnpm "Install pnpm: corepack enable"
  info "Populating the pnpm store..."
  (cd "$REPO_ROOT" && pnpm fetch --frozen-lockfile)
  local store
  store="$(cd "$REPO_ROOT" && pnpm store path 2>/dev/null | tail -1)"
  record_cache_entry app pnpm-store "$store" "$store" ""
  ok "pnpm store ready: ${store}"
}

fetch_lima_image() {
  local url="${1:-${ABARHOST_LIMA_IMAGE_URL:-https://cloud-images.ubuntu.com/noble/current/noble-server-cloudimg-arm64.img}}"
  local name dest part proxy
  name="$(basename "${url%%\?*}")"
  if [[ -z "$name" || "$name" == "/" ]]; then
    fail "Cannot determine the image filename from ${url}"
    exit 2
  fi
  mkdir -p "${ARTIFACT_CACHE}/images/lima"
  dest="${ARTIFACT_CACHE}/images/lima/${name}"
  part="${dest}.part"
  proxy="$(proxy_url)"

  if [[ -f "$dest" ]]; then
    if validate_lima_image "$dest" >/dev/null 2>&1; then
      ok "Cached image already verified: ${dest}"
      return 0
    fi
    warn "Cached image failed verification; re-downloading it."
    rm -f "$dest"
  fi

  info "Downloading (resumable) ${url}"
  if [[ -f "$part" ]]; then
    info "Resuming at $(du -h "$part" | awk '{print $1}')..."
  fi
  local -a args=(-fL --retry 5 --retry-delay 3 -C - -o "$part")
  if [[ -n "$proxy" ]]; then
    args+=(--proxy "$proxy")
  fi
  if ! curl "${args[@]}" "$url"; then
    fail "Download failed. The partial file is kept for resume: ${part}"
    fail "Retry: pnpm infra:cache:fetch lima-image ${url}"
    exit 1
  fi
  mv "$part" "$dest"
  if ! validate_lima_image "$dest"; then
    fail "Downloaded image failed validation: ${dest}"
    exit 1
  fi
  record_cache_entry lima lima-image "$(basename "$dest")" "$dest" "$LIMA_IMAGE_SHA256_ACTUAL"
  ok "Image cached: ${dest}"
  echo "Use it with: export LIMA_IMAGE_PATH=${dest}"
}

import_lima_image() {
  local source="${1:-}"
  if [[ -z "$source" ]]; then
    fail "Usage: pnpm infra:cache:import lima-image <path>"
    exit 2
  fi
  source="$(abspath "$source")"
  if ! validate_lima_image "$source"; then
    exit 1
  fi
  mkdir -p "${ARTIFACT_CACHE}/images/lima"
  local destination="${ARTIFACT_CACHE}/images/lima/$(basename "$source")"
  if [[ "$source" != "$destination" ]]; then
    info "Copying image into the artifact cache (this can take a minute)..."
    cp "$source" "$destination"
  fi
  if [[ "$(sha256_file "$destination")" != "$LIMA_IMAGE_SHA256_ACTUAL" ]]; then
    fail "Copy verification failed for ${destination}"
    exit 1
  fi
  record_cache_entry lima lima-image "$(basename "$destination")" "$destination" "$LIMA_IMAGE_SHA256_ACTUAL"
  ok "Imported Linux image: ${destination}"
  echo "Use it with: export LIMA_IMAGE_PATH=${destination}"
}

import_docker_image() {
  ensure_docker
  local archive="${1:-}"
  if [[ -z "$archive" || ! -f "$archive" ]]; then
    fail "Usage: pnpm infra:cache:import image <path-to-tar>"
    exit 2
  fi
  docker load -i "$archive"
  record_cache_entry import docker-image "$(basename "$archive")" "$(abspath "$archive")" ""
  ok "Loaded image archive: ${archive}"
}

verify_cache() {
  local failures=0 checked=0 archive
  if [[ -f "${ARTIFACT_CACHE}/images/lima/noble-server-cloudimg-arm64.img" ]]; then
    if validate_lima_image "${ARTIFACT_CACHE}/images/lima/noble-server-cloudimg-arm64.img" >/dev/null; then
      ok "Lima image checksum verified."
      checked=$((checked + 1))
    else
      fail "Lima image verification failed."
      failures=$((failures + 1))
    fi
  fi

  shopt -s nullglob
  for archive in "${ARTIFACT_CACHE}"/images/arm64/*.tar; do
    checked=$((checked + 1))
    if tar -tf "$archive" 2>/dev/null | grep -qx 'manifest.json'; then
      ok "Image archive valid: $(basename "$archive")"
    else
      fail "Image archive is not a docker save archive: ${archive}"
      failures=$((failures + 1))
    fi
  done
  shopt -u nullglob

  if (( checked == 0 )); then
    warn "No cached artifacts to verify yet."
  fi
  if (( failures > 0 )); then
    fail "${failures} artifact(s) failed verification."
    return 1
  fi
  ok "Artifact cache verification complete (${checked} artifact(s))."
}

status() {
  local profile="${1:-}"
  printf 'cache: %s\n' "$ARTIFACT_CACHE"
  if [[ -f "${ARTIFACT_CACHE}/apt/packages.txt" ]]; then
    printf 'apt:   %s .deb files (%s), %s indexes\n' \
      "$(find "${ARTIFACT_CACHE}/apt/archives" -name '*.deb' 2>/dev/null | wc -l | tr -d ' ')" \
      "$(du -sh "${ARTIFACT_CACHE}/apt" 2>/dev/null | awk '{print $1}')" \
      "$(find "${ARTIFACT_CACHE}/apt/lists" -type f 2>/dev/null | wc -l | tr -d ' ')"
  else
    printf 'apt:   MISSING (pnpm infra:cache:prefetch apt)\n'
  fi

  local component image purpose
  for component in core notifications dns observability backup build; do
    if [[ -n "$profile" && "$profile" != "$component" ]]; then
      continue
    fi
    printf '%s images:\n' "$component"
    local found=0
    while IFS=$'\t' read -r image_component image purpose; do
      [[ -z "$image_component" || "$image_component" == \#* ]] && continue
      [[ "$image_component" != "$component" ]] && continue
      found=1
      if [[ -f "$(docker_image_cache_file "$image")" ]]; then
        printf '  ✓ %s\n' "$image"
      else
        printf '  ✗ %s (pnpm infra:cache:prefetch images %s)\n' "$image" "$component"
      fi
    done < "$DOCKER_IMAGES_FILE"
    (( found == 0 )) && printf '  (none)\n'
  done

  local store
  store="$(cd "$REPO_ROOT" && pnpm store path 2>/dev/null | tail -1 || true)"
  if [[ -n "$store" && -d "$store" ]]; then
    printf 'pnpm:  store available at %s\n' "$store"
  else
    printf 'pnpm:  MISSING (pnpm infra:cache:prefetch pnpm)\n'
  fi
}

command="${1:-status}"
shift || true
case "$command" in
  status) status "${1:-}" ;;
  prefetch)
    target="${1:-all}"
    case "$target" in
      apt) prefetch_apt ;;
      images) prefetch_images "${2:-core}" ;;
      pnpm) prefetch_pnpm ;;
      all)
        prefetch_apt
        prefetch_images core
        prefetch_pnpm
        ;;
      *) fail "Unknown prefetch target: $target"; usage; exit 2 ;;
    esac
    ;;
  fetch)
    kind="${1:-}"
    case "$kind" in
      lima-image) fetch_lima_image "${2:-}" ;;
      *) fail "Unknown fetch kind: $kind"; usage; exit 2 ;;
    esac
    ;;
  import)
    kind="${1:-}"
    case "$kind" in
      lima-image) import_lima_image "${2:-}" ;;
      image) import_docker_image "${2:-}" ;;
      *) fail "Unknown import kind: $kind"; usage; exit 2 ;;
    esac
    ;;
  verify) verify_cache ;;
  help|-h|--help) usage ;;
  *) fail "Unknown command: $command"; usage; exit 2 ;;
esac
