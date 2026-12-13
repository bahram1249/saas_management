import { INestApplication } from '@nestjs/common';
import type { Agent } from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PrismaService } from '../src/prisma/prisma.module';
import {
  agentFor,
  createTestApp,
  del,
  post,
  registerUser,
  resetDatabase,
  uniqueEmail,
} from './test-app';

function uniqueDomain(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}.example.test`;
}

describe('Domain ownership verification', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let owner: Agent;
  let other: Agent;
  let workspaceId: string;

  beforeAll(async () => {
    const ctx = await createTestApp();
    app = ctx.app;
    prisma = ctx.prisma;
    owner = agentFor(ctx);
    other = agentFor(ctx);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
    const registered = await registerUser(owner, { email: uniqueEmail('domain-owner') });
    workspaceId = registered.workspaceId;
    await registerUser(other, { email: uniqueEmail('domain-other') });
  });

  it('creates a pending claim with a stable TXT record and lists it', async () => {
    const fqdn = uniqueDomain('app');
    const created = await post(owner, `/api/workspaces/${workspaceId}/domains`, { fqdn }).expect(
      201,
    );
    expect(created.body.fqdn).toBe(fqdn);
    expect(created.body.status).toBe('PENDING_VERIFICATION');
    expect(created.body.verification.type).toBe('TXT');
    expect(created.body.verification.name).toBe(`_abarhost.${fqdn}`);
    expect(typeof created.body.verification.value).toBe('string');

    const listed = await owner.get(`/api/workspaces/${workspaceId}/domains`).expect(200);
    expect(listed.body.items).toHaveLength(1);
    expect(listed.body.items[0].verification.value).toBe(created.body.verification.value);
  });

  it('accepts a wildcard claim and verifies the parent TXT record', async () => {
    const base = uniqueDomain('wild');
    const created = await post(owner, `/api/workspaces/${workspaceId}/domains`, {
      fqdn: `*.${base}`,
    }).expect(201);
    expect(created.body.fqdn).toBe(`*.${base}`);
    expect(created.body.verification.name).toBe(`_abarhost.${base}`);
  });

  it('rejects a second claim across tenants and platform base domains', async () => {
    const fqdn = uniqueDomain('taken');
    await post(owner, `/api/workspaces/${workspaceId}/domains`, { fqdn }).expect(201);

    const otherWorkspace = (await other.get('/api/auth/me').expect(200)).body.workspaces[0]
      .id as string;
    const denied = await post(other, `/api/workspaces/${otherWorkspace}/domains`, { fqdn }).expect(
      409,
    );
    expect(denied.body.error.code).toBe('DOMAIN_TAKEN');

    const platform = await post(owner, `/api/workspaces/${workspaceId}/domains`, {
      fqdn: `demo-${Date.now()}.apps.abarhost.local`,
    }).expect(400);
    expect(platform.body.error.code).toBe('VALIDATION_FAILED');
  });

  it('rejects malformed custom certificates and disabled ACME issuance', async () => {
    const fqdn = uniqueDomain('cert');
    const created = await post(owner, `/api/workspaces/${workspaceId}/domains`, { fqdn }).expect(
      201,
    );
    const domainId = created.body.id as string;
    const invalid = await post(
      owner,
      `/api/workspaces/${workspaceId}/domains/${domainId}/certificate/custom`,
      { certPem: 'not-a-certificate'.repeat(10), keyPem: 'not-a-key'.repeat(10) },
    ).expect(400);
    expect(invalid.body.error.code).toBe('VALIDATION_FAILED');

    await prisma.domain.update({
      where: { id: domainId },
      data: { status: 'VERIFIED', verifiedAt: new Date() },
    });
    const disabled = await post(
      owner,
      `/api/workspaces/${workspaceId}/domains/${domainId}/certificate`,
      {},
    ).expect(503);
    expect(disabled.body.error.code).toBe('CERTIFICATE_ISSUANCE_DISABLED');
  });

  it('fails verification when the TXT record is absent and enforces tenancy', async () => {
    const fqdn = uniqueDomain('missing');
    const created = await post(owner, `/api/workspaces/${workspaceId}/domains`, { fqdn }).expect(
      201,
    );
    const domainId = created.body.id as string;

    const failed = await post(
      owner,
      `/api/workspaces/${workspaceId}/domains/${domainId}/verify`,
      {},
    ).expect(400);
    expect(failed.body.error.code).toBe('DOMAIN_VERIFICATION_FAILED');

    const otherWorkspace = (await other.get('/api/auth/me').expect(200)).body.workspaces[0]
      .id as string;
    await post(other, `/api/workspaces/${otherWorkspace}/domains/${domainId}/verify`, {}).expect(
      404,
    );
    await del(other, `/api/workspaces/${otherWorkspace}/domains/${domainId}`).expect(404);

    const stillPending = await prisma.domain.findUniqueOrThrow({ where: { id: domainId } });
    expect(stillPending.status).toBe('PENDING_VERIFICATION');

    await del(owner, `/api/workspaces/${workspaceId}/domains/${domainId}`).expect(200);
    const gone = await prisma.domain.findUnique({ where: { id: domainId } });
    expect(gone).toBeNull();
  });
});
