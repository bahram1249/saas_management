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

# Expose the Docker API to the runtime agent over Lima's host port forwarding.
# This is a development-only listener bound to the guest loopback; production
# builders must use mutual TLS or an SSH tunnel.
if [[ ! -f /etc/systemd/system/docker.service.d/10-abarhost-builder.conf ]]; then
  mkdir -p /etc/systemd/system/docker.service.d
  cat > /etc/systemd/system/docker.service.d/10-abarhost-builder.conf <<'EOF'
[Service]
ExecStart=
ExecStart=/usr/bin/dockerd -H fd:// -H tcp://127.0.0.1:2375 --containerd=/run/containerd/containerd.sock
EOF
  systemctl daemon-reload
  systemctl restart docker
fi
load_cached_docker_images

if ! docker buildx version >/dev/null 2>&1; then
  errlog "docker buildx is unavailable. The docker-buildx package is missing."
  errlog "Run on the host: pnpm infra:cache:prefetch apt"
  exit 1
fi

oklog "Buildx: $(docker buildx version | head -1)"
oklog "Builder provisioning complete."
