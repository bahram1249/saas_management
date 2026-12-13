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

function nonce(): string {
  return `var-nonce-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}
function signature(credential: string) {
  return {
    Authorization: `Bearer ${credential}`,
    'x-agent-timestamp': String(Date.now()),
    'x-agent-nonce': nonce(),
  };
}

describe('Scoped environment variables and apply config', () => {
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
    const registered = await registerUser(owner, { email: uniqueEmail('vars-owner') });
    workspaceId = registered.workspaceId;
    const project = await post(owner, `/api/workspaces/${workspaceId}/projects`, {
      name: 'Variables project',
    }).expect(201);
    projectId = project.body.id as string;
    environmentId = project.body.environments[0].id as string;
    const adminAccount = await registerUser(admin, { email: uniqueEmail('vars-admin') });
    await prisma.user.update({
      where: { id: adminAccount.userId },
      data: { isPlatformAdmin: true },
    });
    const server = await post(admin, '/api/admin/servers', {
      name: 'Variables host',
      hostname: 'vars.example.test',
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
        name: 'Config service',
        image: 'nginxinc/nginx-unprivileged:alpine',
        cpuMillicores: 250,
        memoryMb: 128,
        internalPort: 8080,
      },
    ).expect(201);
    serviceId = service.body.id as string;
    const op = await request(httpServer as never)
      .get('/api/agent/operations/next')
      .set(signature(agentCredential))
      .expect(200);
    await request(httpServer as never)
      .post(`/api/agent/operations/${op.body.id}/result`)
      .set(signature(agentCredential))
      .send({
        status: 'SUCCEEDED',
        result: { containerId: 'vars-container', state: 'running', configVersion: 1 },
      })
      .expect(200);
  });

  it('stores encrypted values, masks secrets, resolves precedence and applies config', async () => {
    await post(owner, `/api/workspaces/${workspaceId}/variables`, {
      scope: 'PROJECT',
      scopeId: projectId,
      key: 'APP_ENV',
      value: 'production',
    }).expect(201);
    await post(owner, `/api/workspaces/${workspaceId}/variables`, {
      scope: 'ENVIRONMENT',
      scopeId: environmentId,
      key: 'APP_ENV',
      value: 'staging',
    }).expect(201);
    const secret = await post(owner, `/api/workspaces/${workspaceId}/variables`, {
      scope: 'SERVICE',
      scopeId: serviceId,
      key: 'DB_PASSWORD',
      value: 'super-secret-value',
      type: 'SECRET',
      isProtected: true,
    }).expect(201);
    expect(secret.body.value).toBe('••••••••');

    const duplicate = await post(owner, `/api/workspaces/${workspaceId}/variables`, {
      scope: 'PROJECT',
      scopeId: projectId,
      key: 'APP_ENV',
      value: 'other',
    }).expect(409);
    expect(duplicate.body.error.code).toBe('CONFLICT');

    const stored = await prisma.environmentVariable.findFirstOrThrow({
      where: { scope: 'SERVICE', scopeId: serviceId, key: 'DB_PASSWORD' },
    });
    expect(stored.valueEncrypted).not.toContain('super-secret-value');

    const list = await owner
      .get(`/api/workspaces/${workspaceId}/variables?scope=SERVICE&scopeId=${serviceId}`)
      .expect(200);
    expect(list.body.items[0].masked).toBe(true);
    expect(JSON.stringify(list.body)).not.toContain('super-secret-value');

    const config = await request(httpServer as never)
      .get(`/api/agent/services/${serviceId}/container-config`)
      .set(signature(agentCredential))
      .expect(200);
    expect(config.body.env.APP_ENV).toBe('staging');
    expect(config.body.env.DB_PASSWORD).toBe('super-secret-value');
    expect(config.body.configVersion).toBeGreaterThan(1);

    const serviceBefore = await prisma.service.findUniqueOrThrow({ where: { id: serviceId } });
    const apply = await post(
      owner,
      `/api/workspaces/${workspaceId}/projects/${projectId}/services/${serviceId}/apply-config`,
      {},
    ).expect(201);
    const op = await request(httpServer as never)
      .get('/api/agent/operations/next')
      .set(signature(agentCredential))
      .expect(200);
    expect(op.body.id).toBe(apply.body.id);
    expect(op.body.type).toBe('APPLY_CONFIG');
    await request(httpServer as never)
      .post(`/api/agent/operations/${apply.body.id}/result`)
      .set(signature(agentCredential))
      .send({
        status: 'SUCCEEDED',
        result: {
          containerId: 'vars-container',
          state: 'running',
          configVersion: serviceBefore.configVersion,
        },
      })
      .expect(200);
    const after = await prisma.service.findUniqueOrThrow({ where: { id: serviceId } });
    expect(after.appliedConfigVersion).toBe(serviceBefore.configVersion);
    expect(after.runtimeStatus).toBe('RUNNING');
  });

  it('resolves service references and exposes a masked connection profile', async () => {
    const target = await post(
      owner,
      `/api/workspaces/${workspaceId}/projects/${projectId}/environments/${environmentId}/services`,
      {
        name: 'Reference DB',
        kind: 'CUSTOM',
        image: 'postgres:16.6-alpine',
        cpuMillicores: 100,
        memoryMb: 128,
        internalPort: 5432,
      },
    ).expect(201);
    await post(owner, `/api/workspaces/${workspaceId}/variables`, {
      scope: 'SERVICE',
      scopeId: target.body.id,
      key: 'POSTGRES_PASSWORD',
      value: 'reference-secret-value',
      type: 'SECRET',
    }).expect(201);
    await post(owner, `/api/workspaces/${workspaceId}/variables`, {
      scope: 'SERVICE',
      scopeId: target.body.id,
      key: 'POSTGRES_USER',
      value: 'abarhost',
    }).expect(201);
    await post(owner, `/api/workspaces/${workspaceId}/variables`, {
      scope: 'SERVICE',
      scopeId: target.body.id,
      key: 'POSTGRES_DB',
      value: 'app',
    }).expect(201);

    const source = await post(
      owner,
      `/api/workspaces/${workspaceId}/projects/${projectId}/environments/${environmentId}/services`,
      {
        name: 'Reference App',
        image: 'nginxinc/nginx-unprivileged:alpine',
        cpuMillicores: 100,
        memoryMb: 128,
      },
    ).expect(201);
    const reference = await post(owner, `/api/workspaces/${workspaceId}/variables`, {
      scope: 'SERVICE',
      scopeId: source.body.id,
      key: 'DATABASE_PASSWORD',
      value: '',
      type: 'REFERENCE',
      referenceServiceId: target.body.id,
      referenceKey: 'POSTGRES_PASSWORD',
    }).expect(201);
    expect(reference.body.type).toBe('REFERENCE');

    const config = await request(httpServer as never)
      .get(`/api/agent/services/${source.body.id}/container-config`)
      .set(signature(agentCredential))
      .expect(200);
    expect(config.body.env.DATABASE_PASSWORD).toBe('reference-secret-value');

    const connection = await owner
      .get(
        `/api/workspaces/${workspaceId}/projects/${projectId}/services/${target.body.id}/connection`,
      )
      .expect(200);
    expect(connection.body.kind).toBe('postgresql');
    expect(connection.body.passwordEnv).toBe('POSTGRES_PASSWORD');
    expect(JSON.stringify(connection.body)).not.toContain('reference-secret-value');
    expect(connection.body.connectionString).toContain('${POSTGRES_PASSWORD}');

    const selfReference = await post(owner, `/api/workspaces/${workspaceId}/variables`, {
      scope: 'SERVICE',
      scopeId: source.body.id,
      key: 'SELF',
      value: '',
      type: 'REFERENCE',
      referenceServiceId: source.body.id,
      referenceKey: 'DATABASE_PASSWORD',
    }).expect(400);
    expect(selfReference.body.error.code).toBe('VARIABLE_REFERENCE_CYCLE');
  });

  it('imports .env content, updates values and enforces tenant scope', async () => {
    const imported = await post(owner, `/api/workspaces/${workspaceId}/variables/import`, {
      scope: 'PROJECT',
      scopeId: projectId,
      content: '# comment\nAPI_URL=https://example.test\nEMPTY=\nexport DEBUG=false\n',
    }).expect(201);
    expect(imported.body.created).toBe(3);

    const variables = await owner
      .get(`/api/workspaces/${workspaceId}/variables?scope=PROJECT&scopeId=${projectId}`)
      .expect(200);
    const apiUrl = variables.body.items.find((item: { key: string }) => item.key === 'API_URL');
    expect(apiUrl.value).toBe('https://example.test');

    await patch(owner, `/api/workspaces/${workspaceId}/variables/${apiUrl.id}`, {
      value: 'https://changed.test',
    }).expect(200);
    const updated = await owner
      .get(`/api/workspaces/${workspaceId}/variables?scope=PROJECT&scopeId=${projectId}`)
      .expect(200);
    expect(updated.body.items.find((item: { key: string }) => item.key === 'API_URL').value).toBe(
      'https://changed.test',
    );

    const other = agentFor({ app, prisma, server: httpServer } as never);
    await registerUser(other, { email: uniqueEmail('vars-other') });
    const denied = await other
      .get(`/api/workspaces/${workspaceId}/variables?scope=PROJECT&scopeId=${projectId}`)
      .expect(404);
    expect(denied.body.error.code).toBe('WORKSPACE_NOT_FOUND');
  });
});
