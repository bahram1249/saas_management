#!/usr/bin/env bash
# Optional builder VM. Uses the same verified base image as the runtime VM.
# Only start it on demand on the 8 GB development host.
set -euo pipefail
source "$(dirname "$0")/lib.sh"

VM_NAME="${ABARHOST_BUILDER_VM:-hosting-builder}"
VM_CPUS="${ABARHOST_BUILDER_CPUS:-2}"
VM_MEMORY="${ABARHOST_BUILDER_MEMORY:-3}"
VM_DISK="${ABARHOST_BUILDER_DISK:-40}"
ABARHOST_APT_MIRROR="${ABARHOST_APT_MIRROR:-$(default_apt_mirror)}"
ABARHOST_OFFLINE="${ABARHOST_OFFLINE:-0}"
mkdir -p "$LOCAL_DIR/lima"

require_command limactl "Install Lima with: brew install lima"
require_command python3 "Install Python 3."
require_command qemu-img "Install QEMU: brew install qemu"

if ! resolve_lima_image; then
  fail "$LIMA_IMAGE_ERROR"
  fail "Run pnpm infra:setup first, or set LIMA_IMAGE_PATH."
  exit 1
fi
if ! validate_lima_image "$LIMA_IMAGE_ABS"; then
  exit 1
fi
IMAGE_LOCATION="$LIMA_IMAGE_ABS"
IMAGE_DIGEST="sha256:${LIMA_IMAGE_SHA256_ACTUAL}"

if ! vm_exists; then
  info "Creating builder VM ${VM_NAME} from the same verified image..."
  CONFIG="${LOCAL_DIR}/lima/${VM_NAME}.yaml"
  write_lima_config "$LIMA_DIR/vm.yaml.tpl" "$CONFIG" "$IMAGE_LOCATION" "$IMAGE_DIGEST"
  limactl create --name "$VM_NAME" --tty=false "$CONFIG"
else
  ok "Existing builder VM preserved: ${VM_NAME}"
fi

if ! vm_running; then
  info "Starting ${VM_NAME}..."
  limactl start "$VM_NAME" --tty=false
fi
wait_for_vm
assert_guest_arch

limactl copy "$(dirname "$0")/provision-common.sh" "$VM_NAME:/tmp/provision-common.sh"
limactl copy "$(dirname "$0")/provision-builder.sh" "$VM_NAME:/tmp/provision-builder.sh"
limactl copy "$COMMON_PACKAGES_FILE" "$VM_NAME:/tmp/abarhost-packages.txt"

if [[ -d "${ARTIFACT_CACHE}/apt/archives" ]] && compgen -G "${ARTIFACT_CACHE}/apt/archives/*.deb" >/dev/null; then
  info "Staging APT artifact cache..."
  APT_TAR="${LOCAL_DIR}/lima/builder-apt-cache.tar"
  COPYFILE_DISABLE=1 tar -C "${ARTIFACT_CACHE}/apt" -cf "$APT_TAR" lists archives
  limactl copy "$APT_TAR" "$VM_NAME:/tmp/abarhost-apt-cache.tar"
  rm -f "$APT_TAR"
  vm_sudo rm -rf /var/cache/abarhost/apt
  vm_sudo mkdir -p /var/cache/abarhost/apt
  vm_sudo tar -C /var/cache/abarhost/apt -xf /tmp/abarhost-apt-cache.tar
  vm_sudo rm -f /tmp/abarhost-apt-cache.tar
fi

PROXY="$(proxy_url)"
NO_PROXY="$(no_proxy_list)"
vm_sudo env \
  ABARHOST_OFFLINE="$ABARHOST_OFFLINE" \
  ABARHOST_APT_CACHE=/var/cache/abarhost/apt \
  ABARHOST_APT_MIRROR="$ABARHOST_APT_MIRROR" \
  ABARHOST_PROXY="$PROXY" \
  ABARHOST_NO_PROXY="$NO_PROXY" \
  ABARHOST_DOCKER_REGISTRY_MIRROR="${ABARHOST_DOCKER_REGISTRY_MIRROR:-}" \
  PACKAGES_FILE=/tmp/abarhost-packages.txt \
  bash /tmp/provision-builder.sh

ok "Builder VM ready: ${VM_NAME}"
echo "  Stop it when idle: pnpm infra:builder:stop"
echo "  BuildKit: limactl shell ${VM_NAME} -- docker buildx version"
