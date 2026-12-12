#!/usr/bin/env bash
# Runs inside the Lima VM as root. Idempotent.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
# shellcheck source=provision-common.sh
source "${SCRIPT_DIR}/provision-common.sh"

XFS_IMAGE="/var/lib/abarhost/xfs.img"
XFS_MOUNT="/var/lib/abarhost/volumes"

log "Provisioning runtime VM (offline=${ABARHOST_OFFLINE}, apt-cache=${ABARHOST_APT_CACHE})"
configure_proxy
configure_apt_mirror

log "Installing Linux dependencies (xfsprogs, Docker Engine, BuildKit)..."
install_packages
install_docker
load_cached_docker_images

mkdir -p /var/lib/abarhost "$XFS_MOUNT"

if [[ ! -f "$XFS_IMAGE" ]]; then
  echo "Creating XFS image ${XFS_IMAGE} (16G sparse)..."
  truncate -s 16G "$XFS_IMAGE"
  mkfs.xfs -f -q "$XFS_IMAGE"
else
  echo "Existing XFS image preserved: ${XFS_IMAGE}"
fi

if ! mountpoint -q "$XFS_MOUNT"; then
  if ! grep -qs "$XFS_IMAGE" /etc/fstab; then
    printf '%s %s xfs loop,prjquota,nofail 0 0\n' "$XFS_IMAGE" "$XFS_MOUNT" >> /etc/fstab
  fi
  if ! mount "$XFS_MOUNT"; then
    errlog "Failed to mount ${XFS_MOUNT}."
    dmesg | tail -20 >&2 || true
    exit 1
  fi
fi

if ! mount | grep " $XFS_MOUNT " | grep -q prjquota; then
  echo "ERROR: XFS volume is not mounted with prjquota" >&2
  mount | grep "$XFS_MOUNT" >&2 || true
  exit 1
fi

# Validate project-quota state using a throwaway project id.
xfs_quota -x -c "state -p" "$XFS_MOUNT" >/dev/null

chmod 0777 "$XFS_MOUNT"
echo "XFS ready: $(df -h "$XFS_MOUNT" | tail -1)"
xfs_quota -x -c "state -p" "$XFS_MOUNT" | head -5

oklog "Runtime provisioning complete."
