# Backup and Recovery

Status: backup engine is Phase 11. This is the operational policy and current platform-data procedure.

## Data classes

1. Platform PostgreSQL (tenants, billing, operations) — critical.
2. Customer volumes/databases — critical, per-service strategies.
3. Deployment artifacts — reproducible/retained.
4. Secrets/encryption keys — critical; losing `APP_ENCRYPTION_KEY` makes encrypted values unrecoverable.
5. Object storage backups — independent failure domain.

## Current platform backup procedure (development/self-hosted)

```bash
# logical dump (UTC), store outside the host
PGPASSWORD=... pg_dump -h localhost -p 55432 -U abarhost -Fc abarhost > abarhost-$(date -u +%Y%m%dT%H%M%SZ).dump

# verify restore into a disposable database
createdb -h localhost -p 55432 -U abarhost abarhost_restore_check
pg_restore -h localhost -p 55432 -U abarhost -d abarhost_restore_check --clean --if-exists dumpfile
```

Encrypt dumps at rest, restrict access, retain according to policy. Test restores regularly; an unverified dump is not a backup.

## Customer data (Phase 11)

- SQL Server: native BACKUP DATABASE to encrypted object storage.
- PostgreSQL: logical dump or supported physical base backup + WAL as configured.
- Redis: RDB/AOF-aware snapshot.
- Object storage: bucket export/versioning.
- Volumes: consistent snapshot or application quiesce; document RPO/RTO per plan.
- Every successful backup: checksum + integrity verification + periodic restore drill.
- Backups encrypted, tenant-scoped, retention-bounded, usage counted.

## Recovery order

1. Provision/recover host and Docker/Traefik.
2. Restore PostgreSQL into a fresh instance; run migrations for the matching version.
3. Restore secrets/encryption key from secure vault.
4. Restore object storage/artifacts.
5. Restore per-service data; verify integrity before starting workloads.
6. Start API/worker/web; verify health and tenant access.
7. Reconcile agent actual state; investigate drift.
8. Record incident timeline and data-loss window.

## Key loss

If `APP_ENCRYPTION_KEY` is lost, encrypted secrets/TLS keys cannot be decrypted. Escalate as a critical incident; do not attempt to guess keys. Rotation requires decrypt/re-encrypt with both keys available.

## Testing

Restore to a disposable environment quarterly (and before major releases) with a documented RPO/RTO result. Never test destructive restores against production.
