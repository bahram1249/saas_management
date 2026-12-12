#!/usr/bin/env bash
set -euo pipefail
source "$(dirname "$0")/lib.sh"

require_command limactl "Install Lima with: brew install lima"
mkdir -p "$LOCAL_DIR"

if ! vm_exists; then
  info "Creating Lima VM ${VM_NAME} (vz, ${VM_CPUS} CPU, ${VM_MEMORY} GiB RAM, ${VM_DISK} GiB disk)..."
  limactl create \
    --name "$VM_NAME" \
    --vm-type vz \
    --cpus "$VM_CPUS" \
    --memory "$VM_MEMORY" \
    --disk "$VM_DISK" \
    --tty=false \
    template:docker
fi

if ! vm_running; then
  info "Starting ${VM_NAME}..."
  limactl start "$VM_NAME" --tty=false
fi
wait_for_vm

info "Provisioning Linux dependencies and XFS project-quota dataset..."
limactl copy "$(dirname "$0")/provision-runtime.sh" "$VM_NAME:/tmp/provision-runtime.sh"
vm_sudo bash /tmp/provision-runtime.sh

info "Building Linux arm64 agent..."
GOOS=linux GOARCH=arm64 go build -o "${LOCAL_DIR}/abarhost-agent-linux-arm64" ./apps/agent/cmd/agent
limactl copy "${LOCAL_DIR}/abarhost-agent-linux-arm64" "$VM_NAME:/tmp/abarhost-agent"
vm_sudo install -m 0755 /tmp/abarhost-agent /usr/local/bin/abarhost-agent

if [[ ! -f "${LOCAL_DIR}/abarhost-agent.service" ]]; then
  cat > "${LOCAL_DIR}/abarhost-agent.service" <<'UNIT'
[Unit]
Description=AbarHost Server Agent
After=network-online.target docker.service abarhost-xfs.service
Wants=network-online.target

[Service]
Type=simple
ExecStart=/usr/local/bin/abarhost-agent run --control-plane http://host.lima.internal:4000 --state-dir /var/lib/abarhost-agent
Restart=always
RestartSec=5
NoNewPrivileges=false

[Install]
WantedBy=multi-user.target
UNIT
fi
limactl copy "${LOCAL_DIR}/abarhost-agent.service" "$VM_NAME:/tmp/abarhost-agent.service"
vm_sudo install -m 0644 /tmp/abarhost-agent.service /etc/systemd/system/abarhost-agent.service
vm_sudo systemctl daemon-reload

info "Building Linux arm64 storage test..."
(cd apps/agent && GOOS=linux GOARCH=arm64 go test -c ./internal/storage -o "${LOCAL_DIR}/abarhost-storage.test")
limactl copy "${LOCAL_DIR}/abarhost-storage.test" "$VM_NAME:/tmp/abarhost-storage.test"
vm_sudo install -m 0755 /tmp/abarhost-storage.test /usr/local/bin/abarhost-storage.test

ok "Local runtime VM ready."
echo
echo "Next steps:"
echo "  1. Create/enroll a server in Admin → Servers using host control plane."
echo "  2. pnpm infra:agent:enroll --token <one-time-token>"
echo "  3. pnpm test:e2e:storage"
echo
echo "Status: pnpm infra:status"
