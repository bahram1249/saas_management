import { INestApplication } from '@nestjs/common';
import type { Agent } from 'supertest';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PrismaService } from '../src/prisma/prisma.module';
import {
  agentFor,
  createTestApp,
  patch,
  post,
  registerUser,
  resetDatabase,
  uniqueEmail,
} from './test-app';

const capabilities = {
  cpuCores: 4,
  memoryMb: 4096,
  diskMb: 50000,
  arch: 'arm64',
  os: 'linux/arm64',
  agentVersion: '0.1.0-test',
  quotaBackend: 'unsupported',
};

function nonce() {
  return `route-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}
function signature(credential: string) {
  return {
    Authorization: `Bearer ${credential}`,
    'x-agent-timestamp': String(Date.now()),
    'x-agent-nonce': nonce(),
  };
}

describe('Routing, exposure and platform subdomains', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let httpServer: unknown;
  let owner: Agent;
  let admin: Agent;
  let workspaceId: string;
  let projectId: string;
  let environmentId: string;
  let serviceId: string;
  let agentCredential: string;

  beforeAll(async () => {
    process.env.PLATFORM_BASE_DOMAINS = 'apps.abarhost.test';
    const ctx = await createTestApp();
    app = ctx.app;
    prisma = ctx.prisma;
    httpServer = ctx.server;
    owner = agentFor(ctx);
    admin = agentFor(ctx);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
    const registered = await registerUser(owner, { email: uniqueEmail('route-owner') });
    workspaceId = registered.workspaceId;
    const project = await post(owner, `/api/workspaces/${workspaceId}/projects`, {
      name: 'Routing project',
    }).expect(201);
    projectId = project.body.id as string;
    environmentId = project.body.environments[0].id as string;

    const adminAccount = await registerUser(admin, { email: uniqueEmail('route-admin') });
    await prisma.user.update({
      where: { id: adminAccount.userId },
      data: { isPlatformAdmin: true },
    });
    const server = await post(admin, '/api/admin/servers', {
      name: 'Routing host',
      hostname: `route-${Date.now()}.example.test`,
      cpuCores: 4,
      memoryMb: 4096,
      diskMb: 50000,
      roles: ['APPLICATION'],
    }).expect(201);
    const token = await post(
      admin,
      `/api/admin/servers/${server.body.id}/enrollment-tokens`,
      {},
    ).expect(201);
    const enrolled = await request(httpServer as never)
      .post('/api/agent/enroll')
      .send({ token: token.body.token, protocolVersion: 1, capabilities })
      .expect(201);
    agentCredential = enrolled.body.credential as string;

    const service = await post(
      owner,
      `/api/workspaces/${workspaceId}/projects/${projectId}/environments/${environmentId}/services`,
      {
        name: 'Web App',
        image: 'nginx:1.27-alpine',
        cpuMillicores: 100,
        memoryMb: 128,
        internalPort: 3000,
        healthPath: '/',
      },
    ).expect(201);
    serviceId = service.body.id as string;
    await prisma.service.update({
      where: { id: serviceId },
      data: { containerId: 'container-routing', containerName: `abarhost-svc-${serviceId}` },
    });
  });

  it('creates an auto-verified platform subdomain when exposed', async () => {
    await patch(
      owner,
      `/api/workspaces/${workspaceId}/projects/${projectId}/services/${serviceId}/exposure`,
      { publiclyExposed: true },
    ).expect(200);
    const domain = await prisma.domain.findFirst({
      where: { serviceId, isPlatformSubdomain: true },
    });
    expect(domain).not.toBeNull();
    expect(domain?.status).toBe('ACTIVE');
    expect(domain?.fqdn).toMatch(/\.apps\.abarhost\.(test|local)$/);
    expect(domain?.verifiedAt).not.toBeNull();
  });

  it('exposes routes only when the service is public and verified', async () => {
    const fqdn = `web-${Date.now()}.example.test`;
    const domain = await post(owner, `/api/workspaces/${workspaceId}/domains`, {
      fqdn,
      serviceId,
    }).expect(201);
    await prisma.domain.update({
      where: { id: domain.body.id },
      data: { status: 'VERIFIED', verifiedAt: new Date() },
    });

    const hidden = await request(httpServer as never)
      .get('/api/agent/routes')
      .set(signature(agentCredential))
      .expect(200);
    expect(
      hidden.body.routes.find((route: { fqdn: string }) => route.fqdn === fqdn),
    ).toBeUndefined();

    const exposed = await patch(
      owner,
      `/api/workspaces/${workspaceId}/projects/${projectId}/services/${serviceId}/exposure`,
      { publiclyExposed: true },
    ).expect(200);
    expect(exposed.body.publiclyExposed).toBe(true);
    const pending = await prisma.operation.findFirst({
      where: { serverId: exposed.body.serverId, type: 'APPLY_ROUTE', status: 'PENDING' },
    });
    expect(pending).not.toBeNull();

    const visible = await request(httpServer as never)
      .get('/api/agent/routes')
      .set(signature(agentCredential))
      .expect(200);
    const route = visible.body.routes.find((item: { fqdn: string }) => item.fqdn === fqdn);
    expect(route).toBeTruthy();
    expect(route.internalPort).toBe(3000);
    expect(route.containerId).toBe('container-routing');

    await patch(
      owner,
      `/api/workspaces/${workspaceId}/projects/${projectId}/services/${serviceId}/exposure`,
      { publiclyExposed: false },
    ).expect(200);
    const gone = await request(httpServer as never)
      .get('/api/agent/routes')
      .set(signature(agentCredential))
      .expect(200);
    expect(gone.body.routes.find((item: { fqdn: string }) => item.fqdn === fqdn)).toBeUndefined();
  });
});
