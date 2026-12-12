#!/usr/bin/env bash
# Local ACME simulator E2E: Pebble issues a certificate to lego.
# PEBBLE_VA_ALWAYS_VALID=1 skips the HTTP challenge, so this verifies the ACME
# protocol, account, order and certificate chain — not public DNS/HTTP reachability.
set -euo pipefail
source "$(dirname "$0")/lib.sh"

NETWORK="${ABARHOST_COMPOSE_NETWORK:-abarhost_default}"
TMP="$(mktemp -d)"
DOMAIN="demo.abarhost.test"

cleanup() {
  rm -rf "$TMP"
  docker compose -f "${REPO_ROOT}/infrastructure/docker/compose.dev.yml" --profile acme \
    stop pebble >/dev/null 2>&1 || true
}
trap cleanup EXIT

if ! docker ps --format '{{.Names}}' | grep -qx abarhost-pebble; then
  info "Starting Pebble ACME simulator..."
  docker compose -f "${REPO_ROOT}/infrastructure/docker/compose.dev.yml" --profile acme \
    up -d pebble >/dev/null
fi
for _ in $(seq 1 30); do
  if curl -ksS "https://localhost:14000/dir" >/dev/null 2>&1; then break; fi
  sleep 1
done
if ! curl -ksS "https://localhost:14000/dir" >/dev/null 2>&1; then
  fail "Pebble did not become ready at https://localhost:14000/dir"
  docker logs abarhost-pebble 2>&1 | tail -20 >&2 || true
  exit 1
fi

info "Requesting a certificate for ${DOMAIN} from Pebble..."
docker run --rm --network "$NETWORK" -v "${TMP}:/out" goacme/lego:latest run \
  --accept-tos \
  --server https://abarhost-pebble:14000/dir \
  --tls-skip-verify \
  --email test@abarhost.local \
  --domains "$DOMAIN" \
  --http --http.address :5002 \
  --path /out >/tmp/abarhost-acme-lego.log 2>&1 || {
    fail "lego could not obtain a certificate; see /tmp/abarhost-acme-lego.log"
    tail -20 /tmp/abarhost-acme-lego.log >&2 || true
    exit 1
  }

CERT="${TMP}/certificates/${DOMAIN}.crt"
KEY="${TMP}/certificates/${DOMAIN}.key"
[[ -s "$CERT" && -s "$KEY" ]] || {
  fail "ACME certificate/private key missing"
  exit 1
}

ISSUER=$(openssl x509 -in "$CERT" -noout -issuer)
SAN=$(openssl x509 -in "$CERT" -noout -ext subjectAltName)
DATES=$(openssl x509 -in "$CERT" -noout -dates)
grep -q 'Pebble' <<< "$ISSUER" || {
  fail "Unexpected issuer: ${ISSUER}"
  exit 1
}
grep -q "DNS:${DOMAIN}" <<< "$SAN" || {
  fail "Certificate SAN is missing ${DOMAIN}: ${SAN}"
  exit 1
}
openssl x509 -in "$CERT" -noout -checkend 86400 >/dev/null || {
  fail "Certificate expires within 24 hours"
  exit 1
}

ok "PASS ACME simulator issued a certificate for ${DOMAIN}."
echo "  issuer: ${ISSUER}"
printf '  %s\n' "$SAN" | head -2
printf '  %s\n' "$DATES" | head -2
echo "  Note: PEBBLE_VA_ALWAYS_VALID=1; public HTTP-01/DNS-01 and Traefik renewal are not verified."
