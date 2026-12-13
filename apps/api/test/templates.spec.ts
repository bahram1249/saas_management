import { INestApplication } from '@nestjs/common';
import type { Agent } from 'supertest';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PrismaService } from '../src/prisma/prisma.module';
import {
  agentFor,
  createTestApp,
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
  quotaBackend: 'xfs-project',
};

function nonce() {
  return `tpl-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}
function signature(credential: string) {
  return {
    Authorization: `Bearer ${credential}`,
    'x-agent-timestamp': String(Date.now()),
    'x-agent-nonce': nonce(),
  };
}

describe('Service templates and marketplace creation', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let httpServer: unknown;
  let owner: Agent;
  let admin: Agent;
  let workspaceId: string;
  let projectId: string;
  let environmentId: string;
  let agentCredential: string;
  let templateKey: string;

  beforeAll(async () => {
    const ctx = await createTestApp();
    app = ctx.app;
    prisma = ctx.prisma;
    httpServer = ctx.server;
    owner = agentFor(ctx);
    admin = agentFor(ctx);
  });
  afterAll(async () => app.close());

  beforeEach(async () => {
    await resetDatabase(prisma);
    const registered = await registerUser(owner, { email: uniqueEmail('tpl-owner') });
    workspaceId = registered.workspaceId;
    const project = await post(owner, `/api/workspaces/${workspaceId}/projects`, {
      name: 'Template project',
    }).expect(201);
    projectId = project.body.id as string;
    environmentId = project.body.environments[0].id as string;
    const adminAccount = await registerUser(admin, { email: uniqueEmail('tpl-admin') });
    await prisma.user.update({
      where: { id: adminAccount.userId },
      data: { isPlatformAdmin: true },
    });
    const server = await post(admin, '/api/admin/servers', {
      name: 'Template host',
      hostname: 'templates.example.test',
      cpuCores: 4,
      memoryMb: 4096,
      diskMb: 50000,
      roles: ['APPLICATION', 'DATABASE'],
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

    templateKey = `cache-${Date.now()}`;
    await post(admin, '/api/admin/templates', {
      key: templateKey,
      name: 'Test Redis',
      category: 'CACHE',
      description: 'Template test',
      versions: [{ version: '7.4', image: 'redis:7.4-alpine', port: 6379 }],
      defaultPort: 6379,
      defaultCpuMillicores: 250,
      defaultMemoryMb: 256,
      configSchema: {},
      enabled: true,
    }).expect(201);
  });

  it('lists templates and provisions a stateless template service', async () => {
    const list = await owner.get('/api/templates').expect(200);
    expect(list.body.items.some((item: { key: string }) => item.key === templateKey)).toBe(true);

    const created = await post(
      owner,
      `/api/workspaces/${workspaceId}/projects/${projectId}/environments/${environmentId}/services/from-template`,
      {
        templateKey,
        version: '7.4',
        name: 'Cache',
        cpuMillicores: 150,
        memoryMb: 192,
      },
    ).expect(201);
    expect(created.body.templateKey).toBe(templateKey);
    expect(created.body.image).toBe('redis:7.4-alpine');
    expect(created.body.internalPort).toBe(6379);

    const op = await request(httpServer as never)
      .get('/api/agent/operations/next')
      .set(signature(agentCredential))
      .expect(200);
    await request(httpServer as never)
      .post(`/api/agent/operations/${op.body.id}/result`)
      .set(signature(agentCredential))
      .send({
        status: 'SUCCEEDED',
        result: { containerId: 'template-container', state: 'running', configVersion: 1 },
      })
      .expect(200);
    const service = await owner
      .get(`/api/workspaces/${workspaceId}/projects/${projectId}/services/${created.body.id}`)
      .expect(200);
    expect(service.body.runtimeStatus).toBe('RUNNING');
  });

  it('generates credentials and waits for the volume before creating the container', async () => {
    const key = `pg-${Date.now()}`;
    await post(admin, '/api/admin/templates', {
      key,
      name: 'Test PostgreSQL',
      category: 'DATABASE',
      description: 'Needs storage',
      versions: [{ version: '16', image: 'postgres:16.6-alpine', port: 5432 }],
      defaultPort: 5432,
      defaultStorageMb: 1024,
      configSchema: {
        volume: { mountPath: '/var/lib/postgresql/data', sizeMb: 1024 },
        secret: ['POSTGRES_PASSWORD'],
        env: { POSTGRES_USER: 'abarhost', POSTGRES_DB: 'app' },
      },
      enabled: true,
    }).expect(201);

    const created = await post(
      owner,
      `/api/workspaces/${workspaceId}/projects/${projectId}/environments/${environmentId}/services/from-template`,
      { templateKey: key, version: '16', name: 'Database' },
    ).expect(201);
    expect(created.body.volumeId).toBeTruthy();
    const credential = created.body.credentials.find(
      (item: { key: string }) => item.key === 'POSTGRES_PASSWORD',
    );
    expect(credential.value.length).toBeGreaterThan(20);

    const stored = await prisma.environmentVariable.findFirstOrThrow({
      where: { scopeId: created.body.id, key: 'POSTGRES_PASSWORD' },
    });
    expect(stored.type).toBe('SECRET');
    expect(stored.valueEncrypted).not.toContain(credential.value);

    const volumeOp = await request(httpServer as never)
      .get('/api/agent/operations/next')
      .set(signature(agentCredential))
      .expect(200);
    expect(volumeOp.body.type).toBe('CREATE_VOLUME');

    const gated = await request(httpServer as never)
      .get('/api/agent/operations/next')
      .set(signature(agentCredential))
      .expect(204);
    expect(gated.body).toEqual({});

    await request(httpServer as never)
      .post(`/api/agent/operations/${volumeOp.body.id}/result`)
      .set(signature(agentCredential))
      .send({ status: 'SUCCEEDED', result: { mountPath: '/volumes/data' } })
      .expect(200);

    const serviceOp = await request(httpServer as never)
      .get('/api/agent/operations/next')
      .set(signature(agentCredential))
      .expect(200);
    expect(serviceOp.body.type).toBe('CREATE_SERVICE');

    const config = await request(httpServer as never)
      .get(`/api/agent/services/${created.body.id}/container-config`)
      .set(signature(agentCredential))
      .expect(200);
    expect(config.body.env.POSTGRES_PASSWORD).toBe(credential.value);
    expect(config.body.env.POSTGRES_USER).toBe('abarhost');
    expect(config.body.volumes[0].destination).toBe('/var/lib/postgresql/data');

    await request(httpServer as never)
      .post(`/api/agent/operations/${serviceOp.body.id}/result`)
      .set(signature(agentCredential))
      .send({
        status: 'SUCCEEDED',
        result: { containerId: 'pg-container', state: 'running', configVersion: 1 },
      })
      .expect(200);
    const detail = await owner
      .get(`/api/workspaces/${workspaceId}/projects/${projectId}/services/${created.body.id}`)
      .expect(200);
    expect(detail.body.runtimeStatus).toBe('RUNNING');
  });

  it('rejects deployment templates and invalid versions', async () => {
    await post(admin, '/api/admin/templates', {
      key: `app-${templateKey}`,
      name: 'Test App',
      category: 'APPLICATION',
      description: 'Needs deployment',
      versions: [{ version: '22', image: 'node:22-alpine' }],
      configSchema: { requiresDeployment: true },
      enabled: true,
    }).expect(201);
    const deployment = await post(
      owner,
      `/api/workspaces/${workspaceId}/projects/${projectId}/environments/${environmentId}/services/from-template`,
      { templateKey: `app-${templateKey}`, version: '22', name: 'App' },
    ).expect(409);
    expect(deployment.body.error.code).toBe('TEMPLATE_REQUIRES_DEPLOYMENT');

    await post(
      owner,
      `/api/workspaces/${workspaceId}/projects/${projectId}/environments/${environmentId}/services/from-template`,
      { templateKey, version: 'does-not-exist', name: 'Cache' },
    ).expect(404);
  });
});
