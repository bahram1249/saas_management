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
  quotaBackend: 'unsupported',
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

  it('rejects storage/deployment templates and invalid versions', async () => {
    await post(admin, '/api/admin/templates', {
      key: `db-${templateKey}`,
      name: 'Test DB',
      category: 'DATABASE',
      description: 'Needs storage',
      versions: [{ version: '16', image: 'postgres:16-alpine', port: 5432 }],
      defaultPort: 5432,
      configSchema: { volume: { mountPath: '/data', sizeMb: 1024 } },
      enabled: true,
    }).expect(201);
    const storage = await post(
      owner,
      `/api/workspaces/${workspaceId}/projects/${projectId}/environments/${environmentId}/services/from-template`,
      { templateKey: `db-${templateKey}`, version: '16', name: 'DB' },
    ).expect(409);
    expect(storage.body.error.code).toBe('TEMPLATE_REQUIRES_STORAGE');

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
