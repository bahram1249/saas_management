#!/usr/bin/env bash
# Runs inside the builder Lima VM as root. Idempotent.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
# shellcheck source=provision-common.sh
source "${SCRIPT_DIR}/provision-common.sh"

log "Provisioning builder VM (offline=${ABARHOST_OFFLINE}, apt-cache=${ABARHOST_APT_CACHE})"
configure_proxy
configure_apt_mirror

log "Installing Docker Engine and BuildKit..."
install_packages
install_docker
load_cached_docker_images

if ! docker buildx version >/dev/null 2>&1; then
  errlog "docker buildx is unavailable. The docker-buildx package is missing."
  errlog "Run on the host: pnpm infra:cache:prefetch apt"
  exit 1
fi

oklog "Buildx: $(docker buildx version | head -1)"
oklog "Builder provisioning complete."
