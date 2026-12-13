import { INestApplication } from '@nestjs/common';
import { createServer, type Server } from 'node:http';
import type { Agent } from 'supertest';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PrismaService } from '../src/prisma/prisma.module';
import { ObservabilityService } from '../src/observability/observability.service';
import { NotificationsService } from '../src/notifications/notifications.service';
import {
  agentFor,
  createTestApp,
  del,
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
  return `obs-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}
function signature(credential: string) {
  return {
    Authorization: `Bearer ${credential}`,
    'x-agent-timestamp': String(Date.now()),
    'x-agent-nonce': nonce(),
  };
}

async function waitForOperation(prisma: PrismaService, type: string) {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const operation = await prisma.operation.findFirst({
      where: { type: type as never, status: 'PENDING' },
      orderBy: { createdAt: 'desc' },
    });
    if (operation) return operation;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error(`operation ${type} was not created`);
}

describe('Observability', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let httpServer: unknown;
  let owner: Agent;
  let other: Agent;
  let admin: Agent;
  let workspaceId: string;
  let projectId: string;
  let serviceId: string;
  let agentCredential: string;

  beforeAll(async () => {
    const ctx = await createTestApp();
    app = ctx.app;
    prisma = ctx.prisma;
    httpServer = ctx.server;
    owner = agentFor(ctx);
    other = agentFor(ctx);
    admin = agentFor(ctx);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
    const registered = await registerUser(owner, { email: uniqueEmail('obs-owner') });
    workspaceId = registered.workspaceId;
    const project = await post(owner, `/api/workspaces/${workspaceId}/projects`, {
      name: 'Obs project',
    }).expect(201);
    projectId = project.body.id as string;
    const environmentId = project.body.environments[0].id as string;

    const adminAccount = await registerUser(admin, { email: uniqueEmail('obs-admin') });
    await prisma.user.update({
      where: { id: adminAccount.userId },
      data: { isPlatformAdmin: true },
    });
    const server = await post(admin, '/api/admin/servers', {
      name: 'Obs host',
      hostname: `obs-${Date.now()}.example.test`,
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
        name: 'Obs service',
        image: 'nginx:1.27-alpine',
        cpuMillicores: 100,
        memoryMb: 128,
        internalPort: 3000,
      },
    ).expect(201);
    serviceId = service.body.id as string;
    await prisma.service.update({
      where: { id: serviceId },
      data: {
        containerId: 'obs-container',
        containerName: `abarhost-svc-${serviceId}`,
        runtimeStatus: 'RUNNING',
      },
    });
    const createOp = await request(httpServer as never)
      .get('/api/agent/operations/next')
      .set(signature(agentCredential))
      .expect(200);
    await request(httpServer as never)
      .post(`/api/agent/operations/${createOp.body.id}/result`)
      .set(signature(agentCredential))
      .send({ status: 'SUCCEEDED', result: { containerId: 'obs-container' } })
      .expect(200);
  });

  it('fetches, stores and tenant-scopes workload logs', async () => {
    const pending = post(
      owner,
      `/api/workspaces/${workspaceId}/projects/${projectId}/services/${serviceId}/logs/fetch`,
      { tail: 10 },
    ).then((response) => response);
    const operation = await waitForOperation(prisma, 'FETCH_LOGS');
    const next = await request(httpServer as never)
      .get('/api/agent/operations/next')
      .set(signature(agentCredential))
      .expect(200);
    expect(next.body.type).toBe('FETCH_LOGS');
    await request(httpServer as never)
      .post(`/api/agent/operations/${next.body.id}/result`)
      .set(signature(agentCredential))
      .send({
        status: 'SUCCEEDED',
        result: {
          lines: [
            { stream: 'stdout', line: 'listening on 3000', timestamp: new Date().toISOString() },
            { stream: 'stderr', line: 'warn: test', timestamp: new Date().toISOString() },
          ],
        },
      })
      .expect(200);
    const response = await pending;
    expect(response.status).toBe(201);
    expect(response.body.items).toHaveLength(2);
    const lines = response.body.items.map((item: { line: string }) => item.line);
    expect(lines).toContain('listening on 3000');
    expect(lines).toContain('warn: test');
    expect(response.body.items.some((item: { stream: string }) => item.stream === 'STDERR')).toBe(
      true,
    );
    expect(operation.id).toBeTruthy();

    const search = await owner
      .get(
        `/api/workspaces/${workspaceId}/projects/${projectId}/services/${serviceId}/logs?query=warn`,
      )
      .expect(200);
    expect(search.body.items).toHaveLength(1);

    await registerUser(other, { email: uniqueEmail('obs-other') });
    const otherWorkspace = (await other.get('/api/auth/me').expect(200)).body.workspaces[0].id;
    await other
      .get(`/api/workspaces/${otherWorkspace}/projects/${projectId}/services/${serviceId}/logs`)
      .expect(404);
  });

  it('fetches and stores a real metric sample shape', async () => {
    const pending = post(
      owner,
      `/api/workspaces/${workspaceId}/projects/${projectId}/services/${serviceId}/metrics/fetch`,
      {},
    ).then((response) => response);
    await waitForOperation(prisma, 'FETCH_METRICS');
    const next = await request(httpServer as never)
      .get('/api/agent/operations/next')
      .set(signature(agentCredential))
      .expect(200);
    expect(next.body.type).toBe('FETCH_METRICS');
    await request(httpServer as never)
      .post(`/api/agent/operations/${next.body.id}/result`)
      .set(signature(agentCredential))
      .send({
        status: 'SUCCEEDED',
        result: {
          metrics: {
            cpuPercent: 12.5,
            memoryBytes: 1048576,
            memoryLimitBytes: 134217728,
            networkRxBytes: 10,
            networkTxBytes: 20,
            pids: 3,
            sampledAt: new Date().toISOString(),
          },
        },
      })
      .expect(200);
    const response = await pending;
    expect(response.status).toBe(201);
    expect(response.body.items).toHaveLength(1);
    expect(response.body.items[0].cpuPercent).toBe(12.5);
    expect(response.body.items[0].memoryBytes).toBe('1048576');
  });

  it('creates expiring terminal sessions and rejects reuse after close', async () => {
    const session = await post(
      owner,
      `/api/workspaces/${workspaceId}/projects/${projectId}/services/${serviceId}/terminal/sessions`,
      {},
    ).expect(201);
    const observability = app.get(ObservabilityService);
    const authorized = await observability.authorizeTerminal(session.body.id, session.body.token);
    expect(authorized.serviceId).toBe(serviceId);
    await del(
      owner,
      `/api/workspaces/${workspaceId}/projects/${projectId}/services/${serviceId}/terminal/sessions/${session.body.id}`,
    ).expect(200);
    await expect(
      observability.authorizeTerminal(session.body.id, session.body.token),
    ).rejects.toThrow();
  });

  it('evaluates alert rules and delivers webhook notifications', async () => {
    const received: string[] = [];
    const server: Server = createServer((request, response) => {
      let body = '';
      request.on('data', (chunk) => {
        body += chunk;
      });
      request.on('end', () => {
        received.push(body);
        response.writeHead(204).end();
      });
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('no port');
    try {
      await post(owner, `/api/workspaces/${workspaceId}/notification-channels`, {
        type: 'WEBHOOK',
        target: `http://127.0.0.1:${address.port}/hook`,
      }).expect(201);
      await post(owner, `/api/workspaces/${workspaceId}/alerts`, {
        name: 'CPU high',
        serviceId,
        metric: 'CPU_PERCENT',
        comparator: 'ABOVE',
        threshold: 50,
        windowMinutes: 5,
      }).expect(201);
      await prisma.serviceMetric.create({
        data: {
          workspaceId,
          serviceId,
          cpuPercent: 91,
          memoryBytes: 1024n,
          memoryLimitBytes: 2048n,
          sampledAt: new Date(),
        },
      });
      const observability = app.get(ObservabilityService);
      const result = await observability.evaluateAlerts();
      expect(result.triggered).toBe(1);
      const notifications = app.get(NotificationsService);
      await notifications.notify({
        workspaceId,
        type: 'MAINTENANCE',
        dedupKey: `webhook-test:${Date.now()}`,
        metadata: { test: true },
      });
      for (let attempt = 0; attempt < 40 && received.length < 2; attempt += 1) {
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
      expect(received.length).toBeGreaterThanOrEqual(1);
      expect(received.join('\n')).toContain('RESOURCE_EXHAUSTION');
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
