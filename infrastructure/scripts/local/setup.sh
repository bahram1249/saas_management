#!/usr/bin/env bash
set -euo pipefail
source "$(dirname "$0")/lib.sh"

require_command limactl "Install Lima with: brew install lima"
require_command python3 "Install Python 3 (included with Xcode command line tools)."
require_command go "Install Go 1.24+: brew install go"
require_command qemu-img "Install QEMU for image conversion/validation: brew install qemu"
mkdir -p "$LOCAL_DIR/lima"

ABARHOST_APT_MIRROR="${ABARHOST_APT_MIRROR:-$(default_apt_mirror)}"
ABARHOST_OFFLINE="${ABARHOST_OFFLINE:-0}"
export ABARHOST_APT_MIRROR ABARHOST_OFFLINE

# ---------------------------------------------------------------------------
# 1. Resolve and verify the base image. Local images always win.
# ---------------------------------------------------------------------------
IMAGE_LOCATION=""
IMAGE_DIGEST=""
REMOTE_IMAGE=0

if resolve_lima_image; then
  if ! validate_lima_image "$LIMA_IMAGE_ABS"; then
    fail "Refusing to create a VM from an invalid image."
    exit 1
  fi
  IMAGE_LOCATION="$LIMA_IMAGE_ABS"
  IMAGE_DIGEST="sha256:${LIMA_IMAGE_SHA256_ACTUAL}"
elif [[ "${ABARHOST_ALLOW_REMOTE_IMAGE:-0}" == "1" ]]; then
  warn "$LIMA_IMAGE_ERROR"
  warn "Remote image fallback is enabled (ABARHOST_ALLOW_REMOTE_IMAGE=1)."
  REMOTE_IMAGE=1
  IMAGE_LOCATION="${ABARHOST_LIMA_IMAGE_URL:-https://cloud-images.ubuntu.com/noble/current/noble-server-cloudimg-arm64.img}"
  IMAGE_DIGEST="${ABARHOST_LIMA_IMAGE_SHA256:-}"
  warn "Remote image: ${IMAGE_LOCATION}"
  warn "Remote downloads may be slow. For reproducible offline setups use LIMA_IMAGE_PATH."
else
  fail "$LIMA_IMAGE_ERROR"
  fail "Set LIMA_IMAGE_PATH to a verified Ubuntu arm64 cloud image, for example:"
  fail "  export LIMA_IMAGE_PATH=/Volumes/bahram/VM/noble-server-cloudimg-arm64.img"
  fail "Or import it into the artifact cache: pnpm infra:cache:import lima-image <path>"
  fail "To allow a remote download instead: ABARHOST_ALLOW_REMOTE_IMAGE=1 pnpm infra:setup"
  exit 1
fi

# ---------------------------------------------------------------------------
# 2. Create only when absent. Existing VMs and data are never recreated.
# ---------------------------------------------------------------------------
if ! vm_exists; then
  info "Creating Lima VM ${VM_NAME} (vz, ${VM_CPUS} CPU, ${VM_MEMORY} GiB RAM, ${VM_DISK} GiB disk)..."
  CONFIG="${LOCAL_DIR}/lima/${VM_NAME}.yaml"
  write_lima_config "$LIMA_DIR/vm.yaml.tpl" "$CONFIG" "$IMAGE_LOCATION" "$IMAGE_DIGEST"
  limactl create --name "$VM_NAME" --tty=false "$CONFIG"
else
  ok "Existing VM preserved: ${VM_NAME} (no recreate, no data reset)"
fi

if ! vm_running; then
  info "Starting ${VM_NAME}..."
  limactl start "$VM_NAME" --tty=false
fi
wait_for_vm
assert_guest_arch

if [[ "$REMOTE_IMAGE" == "1" ]]; then
  warn "VM uses the remote fallback image; checksum verification was delegated to Lima (${IMAGE_DIGEST:-unpinned})."
fi

# ---------------------------------------------------------------------------
# 3. Stage provisioning scripts and cached artifacts.
# ---------------------------------------------------------------------------
info "Staging provisioning scripts..."
limactl copy "$(dirname "$0")/provision-common.sh" "$VM_NAME:/tmp/provision-common.sh"
limactl copy "$(dirname "$0")/provision-runtime.sh" "$VM_NAME:/tmp/provision-runtime.sh"
limactl copy "$COMMON_PACKAGES_FILE" "$VM_NAME:/tmp/abarhost-packages.txt"

APT_TAR="${LOCAL_DIR}/lima/apt-cache.tar"
if [[ -d "${ARTIFACT_CACHE}/apt/archives" ]] && compgen -G "${ARTIFACT_CACHE}/apt/archives/*.deb" >/dev/null; then
  info "Staging APT artifact cache ($(du -sh "${ARTIFACT_CACHE}/apt" | awk '{print $1}'))..."
  COPYFILE_DISABLE=1 tar -C "${ARTIFACT_CACHE}/apt" -cf "$APT_TAR" lists archives
  limactl copy "$APT_TAR" "$VM_NAME:/tmp/abarhost-apt-cache.tar"
  rm -f "$APT_TAR"
  vm_sudo rm -rf /var/cache/abarhost/apt
  vm_sudo mkdir -p /var/cache/abarhost/apt
  vm_sudo tar -C /var/cache/abarhost/apt -xf /tmp/abarhost-apt-cache.tar
  vm_sudo rm -f /tmp/abarhost-apt-cache.tar
else
  warn "No APT artifact cache found; provisioning will require network access."
  warn "Prefetch it on the host: pnpm infra:cache:prefetch apt"
fi

if [[ "${ABARHOST_SYNC_DOCKER_IMAGES:-0}" == "1" ]]; then
  if compgen -G "${ARTIFACT_CACHE}/images/arm64/*.tar" >/dev/null; then
    info "Staging cached ARM64 container images..."
    vm_sudo rm -rf /var/cache/abarhost/images
    vm_sudo mkdir -p /var/cache/abarhost/images
    for archive in "${ARTIFACT_CACHE}"/images/arm64/*.tar; do
      limactl copy "$archive" "$VM_NAME:/tmp/$(basename "$archive")"
      vm_sudo mv "/tmp/$(basename "$archive")" /var/cache/abarhost/images/
    done
    ABARHOST_IMPORT_DOCKER_IMAGES=1
  else
    warn "ABARHOST_SYNC_DOCKER_IMAGES=1 but no cached images were found."
    warn "Prefetch them on the host: pnpm infra:cache:prefetch images core"
  fi
fi

# ---------------------------------------------------------------------------
# 4. Provision inside the guest (Docker, XFS, dependencies).
# ---------------------------------------------------------------------------
PROXY="$(proxy_url)"
NO_PROXY="$(no_proxy_list)"
info "Provisioning Linux dependencies and XFS project-quota dataset..."
vm_sudo env \
  ABARHOST_OFFLINE="$ABARHOST_OFFLINE" \
  ABARHOST_APT_CACHE=/var/cache/abarhost/apt \
  ABARHOST_APT_MIRROR="$ABARHOST_APT_MIRROR" \
  ABARHOST_PROXY="$PROXY" \
  ABARHOST_NO_PROXY="$NO_PROXY" \
  ABARHOST_DOCKER_REGISTRY_MIRROR="${ABARHOST_DOCKER_REGISTRY_MIRROR:-}" \
  ABARHOST_IMPORT_DOCKER_IMAGES="${ABARHOST_IMPORT_DOCKER_IMAGES:-0}" \
  PACKAGES_FILE=/tmp/abarhost-packages.txt \
  bash /tmp/provision-runtime.sh

# ---------------------------------------------------------------------------
# 5. Build/install the Linux agent and storage test (unchanged agent logic).
# ---------------------------------------------------------------------------
info "Building Linux arm64 agent..."
(
  cd apps/agent
  CGO_ENABLED=0 GOOS=linux GOARCH=arm64 go build -o "${LOCAL_DIR}/abarhost-agent-linux-arm64" ./cmd/agent
)
limactl copy "${LOCAL_DIR}/abarhost-agent-linux-arm64" "$VM_NAME:/tmp/abarhost-agent"
vm_sudo install -m 0755 /tmp/abarhost-agent /usr/local/bin/abarhost-agent

AGENT_UNIT="${LOCAL_DIR}/lima/abarhost-agent.service"
cat > "$AGENT_UNIT" <<'UNIT'
[Unit]
Description=AbarHost Server Agent
After=network-online.target docker.service local-fs.target
Wants=network-online.target docker.service

[Service]
Type=simple
Environment=ABARHOST_BUILDER_DOCKER_HOST=tcp://host.lima.internal:2375
ExecStart=/usr/local/bin/abarhost-agent run --control-plane http://host.lima.internal:4000 --state-dir /var/lib/abarhost-agent
Restart=always
RestartSec=5
StateDirectory=abarhost-agent
StateDirectoryMode=0700

[Install]
WantedBy=multi-user.target
UNIT
limactl copy "$AGENT_UNIT" "$VM_NAME:/tmp/abarhost-agent.service"
vm_sudo install -m 0644 /tmp/abarhost-agent.service /etc/systemd/system/abarhost-agent.service
vm_sudo systemctl daemon-reload

info "Building Linux arm64 storage test..."
(
  cd apps/agent
  CGO_ENABLED=0 GOOS=linux GOARCH=arm64 go test -c ./internal/storage -o "${LOCAL_DIR}/abarhost-storage.test"
)
limactl copy "${LOCAL_DIR}/abarhost-storage.test" "$VM_NAME:/tmp/abarhost-storage.test"
vm_sudo install -m 0755 /tmp/abarhost-storage.test /usr/local/bin/abarhost-storage.test

# ---------------------------------------------------------------------------
# 6. Post-provision verification.
# ---------------------------------------------------------------------------
info "Verifying guest Docker and XFS mount..."
vm_sudo docker version --format 'docker: {{.Server.Version}}'
vm_shell bash -lc 'mount | grep " /var/lib/abarhost/volumes " | grep -q prjquota && echo "xfs: mounted with prjquota"'
vm_shell bash -lc 'xfs_quota -x -c "state -p" /var/lib/abarhost/volumes | head -3'

ok "Local runtime VM ready."
echo "  VM:    ${VM_NAME} (${VM_CPUS} CPU, ${VM_MEMORY} GiB RAM, ${VM_DISK} GiB disk)"
if [[ "$REMOTE_IMAGE" == "1" ]]; then
  echo "  Image: ${IMAGE_LOCATION} (remote fallback)"
else
  echo "  Image: ${LIMA_IMAGE_ABS} (sha256 ${LIMA_IMAGE_SHA256_ACTUAL})"
fi
echo
echo "Next steps:"
echo "  1. Create/enroll a server in Admin → Servers using host control plane."
echo "  2. pnpm infra:agent:enroll --token <one-time-token>"
echo "  3. pnpm test:e2e:storage"
echo
echo "Status: pnpm infra:status"
