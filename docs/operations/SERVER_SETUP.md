# Server Setup

Status: enrollment/heartbeat/probe implemented and verified with a local agent (Phase 04). Automated installer/systemd packaging and Linux production verification are Phase 17 gates.

## Target server

- Ubuntu 24.04 LTS, x86_64 or arm64
- Docker Engine 27+ (no Docker socket exposure to tenants)
- Traefik v3 on workload servers (Phase 08)
- Agent service with access to the Docker socket; the agent never exposes the socket to workloads. Run exactly one agent process per server.
- Filesystem supporting project quotas for volume quotas (XFS recommended) or approved loopback strategy
- Loopback mode requires root, `mkfs.ext4`, `mount`, `fallocate`, `umount`, and loop devices. The agent reports `quotaBackend=loopback-ext4` only when available.
- Time synchronized (chrony/systemd-timesyncd) for replay windows

## Firewall

Inbound:

- 22/tcp restricted to admin IPs (optional, break-glass)
- 80/tcp, 443/tcp for public services (Traefik)
- **No inbound agent management port**
- No public Docker API, PostgreSQL, Redis, or control-plane database.

Outbound:

- 443/tcp to the control plane (TLS)
- Registry/object storage endpoints required for pulls/backups
- OS/package repositories as required

## Agent installation (current)

Build the agent binary or install a release artifact, then use the one-time command shown in Admin → Servers → Connect agent:

```bash
abarhost-agent enroll --control-plane https://<control-plane> --token <one-time-token> --state-dir /var/lib/abarhost-agent
abarhost-agent run --control-plane https://<control-plane> --state-dir /var/lib/abarhost-agent
```

For a first run, `run --token <token>` enrolls automatically. State is written `0600` in a `0700` directory. The control plane must be HTTPS outside localhost.

Automated installer checksum verification, service user creation and systemd unit packaging are deferred to Phase 17 (tracked in BLOCKERS). Do not run as root in production until that packaging is reviewed; Docker operations will require a constrained privileged mechanism documented with Phase 05.

## Post-install checks

- Agent appears online with correct CPU/RAM/disk/arch in Admin → Servers.
- Heartbeat recency < 45s.
- `systemctl status abarhost-agent` healthy; logs contain no secrets.
- Test probe operation completes; duplicate submission returns the same result.
- Create a simple unprivileged container service; verify `docker inspect` limits and that stop/delete work.
- Kill the control plane temporarily: running containers continue, agent reconnects and reconciles.

## Capacity

Reserve headroom (default 15–20%) for system/Traefik/build overhead. Never schedule workloads beyond reported capacity; maintenance mode stops new placements.
