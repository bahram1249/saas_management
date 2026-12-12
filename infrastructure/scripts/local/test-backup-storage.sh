#!/usr/bin/env bash
# Verify the local backup object store with a real put/get/checksum cycle.
set -euo pipefail
source "$(dirname "$0")/lib.sh"

MINIO_URL="${MINIO_URL:-http://localhost:9000}"
NETWORK="${ABARHOST_COMPOSE_NETWORK:-abarhost_default}"
TMP="$(mktemp -d)"
BUCKET="abarhost-backup-e2e"

cleanup() {
  rm -rf "$TMP"
  docker compose -f "${REPO_ROOT}/infrastructure/docker/compose.dev.yml" --profile backup \
    stop minio >/dev/null 2>&1 || true
}
trap cleanup EXIT

if ! docker ps --format '{{.Names}}' | grep -qx abarhost-minio; then
  info "Starting MinIO backup profile..."
  docker compose -f "${REPO_ROOT}/infrastructure/docker/compose.dev.yml" --profile backup \
    up -d minio >/dev/null
fi

for _ in $(seq 1 30); do
  if curl -fsS "${MINIO_URL}/minio/health/live" >/dev/null 2>&1; then break; fi
  sleep 1
done
if ! curl -fsS "${MINIO_URL}/minio/health/live" >/dev/null 2>&1; then
  fail "MinIO did not become healthy at ${MINIO_URL}"
  docker logs abarhost-minio 2>&1 | tail -20 >&2 || true
  exit 1
fi

dd if=/dev/urandom of="${TMP}/payload.bin" bs=1024 count=2048 2>/dev/null
SHA_BEFORE=$(shasum -a 256 "${TMP}/payload.bin" | awk '{print $1}')

info "Writing and reading a 2 MiB object in MinIO..."
docker run --rm --network "$NETWORK" -v "${TMP}:/payload" --entrypoint /bin/sh \
  pgsty/minio:latest -ec '
    mc alias set local http://minio:9000 abarhost abarhost_dev_minio_only >/dev/null
    mc mb --ignore-existing local/abarhost-backup-e2e >/dev/null
    mc cp /payload/payload.bin local/abarhost-backup-e2e/payload.bin >/dev/null
    mc stat local/abarhost-backup-e2e/payload.bin >/dev/null
    mc cat local/abarhost-backup-e2e/payload.bin > /payload/roundtrip.bin
    mc rm local/abarhost-backup-e2e/payload.bin >/dev/null
    mc rb local/abarhost-backup-e2e >/dev/null
  '

SHA_AFTER=$(shasum -a 256 "${TMP}/roundtrip.bin" | awk '{print $1}')
if [[ "$SHA_BEFORE" != "$SHA_AFTER" ]]; then
  fail "MinIO round-trip checksum mismatch"
  exit 1
fi

if docker run --rm --network "$NETWORK" --entrypoint /bin/sh pgsty/minio:latest -c \
  'mc alias set local http://minio:9000 abarhost abarhost_dev_minio_only >/dev/null && mc ls local/abarhost-backup-e2e' >/dev/null 2>&1; then
  fail "Bucket still exists after cleanup"
  exit 1
fi

ok "PASS MinIO object storage put/get/checksum/delete verified (dev credentials only)."
echo "  Bucket=${BUCKET} checksum=${SHA_BEFORE}"
