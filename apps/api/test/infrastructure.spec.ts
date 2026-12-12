import { INestApplication } from '@nestjs/common';
import type { Agent } from 'supertest';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PrismaService } from '../src/prisma/prisma.module';
import { ServerHealthService } from '../src/agents/server-health.service';
import { OperationSweeperService } from '../src/agents/operation-sweeper.service';
import {
  agentFor,
  createTestApp,
  del,
  patch,
  post,
  registerUser,
  resetDatabase,
  TEST_ORIGIN,
  uniqueEmail,
} from './test-app';

const capabilities = {
  cpuCores: 8,
  memoryMb: 16384,
  diskMb: 200000,
  arch: 'arm64',
  os: 'linux/arm64',
  agentVersion: '0.1.0-test',
};

function nonce(): string {
  return `nonce-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

function signature(credential: string, customNonce = nonce()) {
  return {
    Authorization: `Bearer ${credential}`,
    'x-agent-timestamp': String(Date.now()),
    'x-agent-nonce': customNonce,
  };
}

describe('Infrastructure and agent protocol', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let admin: Agent;
  let server: unknown;
  let workspaceId: string;

  beforeAll(async () => {
    const ctx = await createTestApp();
    app = ctx.app;
    prisma = ctx.prisma;
    server = ctx.server;
    admin = agentFor(ctx);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
    const registered = await registerUser(admin, { email: uniqueEmail('platform-admin') });
    workspaceId = registered.workspaceId;
    await prisma.user.update({
      where: { id: registered.userId },
      data: { isPlatformAdmin: true },
    });
  });

  it('registers a server, enrolls an agent, probes it and revokes it', async () => {
    const created = await post(admin, '/api/admin/servers', {
      name: 'Production 1',
      hostname: 'server-1.example.test',
      cpuCores: 8,
      memoryMb: 16384,
      diskMb: 200000,
      roles: ['APPLICATION'],
      labels: ['production'],
    }).expect(201);
    expect(created.body.status).toBe('OFFLINE');
    expect(created.body.agent).toBeNull();
    const serverId = created.body.id as string;

    const tokenResponse = await post(admin, `/api/admin/servers/${serverId}/enrollment-tokens`, {
      ttlMinutes: 30,
    }).expect(201);
    const enrollmentToken = tokenResponse.body.token as string;
    expect(enrollmentToken.startsWith('agte_')).toBe(true);
    expect(tokenResponse.body.installCommand).toContain('abarhost-agent run');

    const mismatch = await request(server as never)
      .post('/api/agent/enroll')
      .send({ token: enrollmentToken, protocolVersion: 2, capabilities })
      .expect(400);
    expect(mismatch.body.error.code).toBe('AGENT_PROTOCOL_MISMATCH');

    const enrollResponse = await request(server as never)
      .post('/api/agent/enroll')
      .send({
        token: enrollmentToken,
        hostname: 'server-1.example.test',
        protocolVersion: 1,
        capabilities,
      })
      .expect(201);
    expect(enrollResponse.body.serverId).toBe(serverId);
    expect(enrollResponse.body.credential.startsWith('abha_')).toBe(true);
    const credential = enrollResponse.body.credential as string;

    // Token is single use.
    await request(server as never)
      .post('/api/agent/enroll')
      .send({ token: enrollmentToken, protocolVersion: 1, capabilities })
      .expect(401);

    const heartbeat = await request(server as never)
      .post('/api/agent/heartbeat')
      .set(signature(credential))
      .send({ agentVersion: '0.1.0-test', capabilities })
      .expect(200);
    expect(heartbeat.body.maintenanceMode).toBe(false);

    // Missing or replayed signature metadata is rejected.
    await request(server as never)
      .post('/api/agent/heartbeat')
      .set({ Authorization: `Bearer ${credential}` })
      .send({ agentVersion: '0.1.0-test' })
      .expect(401);

    const replayNonce = nonce();
    await request(server as never)
      .post('/api/agent/heartbeat')
      .set(signature(credential, replayNonce))
      .send({ agentVersion: '0.1.0-test' })
      .expect(200);
    const replayed = await request(server as never)
      .post('/api/agent/heartbeat')
      .set({
        Authorization: `Bearer ${credential}`,
        'x-agent-timestamp': String(Date.now()),
        'x-agent-nonce': replayNonce,
      })
      .send({ agentVersion: '0.1.0-test' })
      .expect(409);
    expect(replayed.body.error.code).toBe('AGENT_NONCE_REPLAYED');

    const list = await admin.get('/api/admin/servers').expect(200);
    expect(list.body.items[0].status).toBe('ONLINE');
    expect(list.body.items[0].agent).not.toBeNull();

    const probe = await post(admin, `/api/admin/servers/${serverId}/probe`, {}).expect(201);
    const operationId = probe.body.id as string;

    const next = await request(server as never)
      .get('/api/agent/operations/next')
      .set(signature(credential))
      .expect(200);
    expect(next.body.id).toBe(operationId);
    expect(next.body.type).toBe('AGENT_PROBE');

    const result = await request(server as never)
      .post(`/api/agent/operations/${operationId}/result`)
      .set(signature(credential))
      .send({
        status: 'SUCCEEDED',
        result: { capabilities, probedAt: new Date().toISOString() },
      })
      .expect(200);
    expect(result.body.status).toBe('SUCCEEDED');
    expect(result.body.progress).toBe(100);

    const duplicate = await request(server as never)
      .post(`/api/agent/operations/${operationId}/result`)
      .set(signature(credential))
      .send({ status: 'FAILED', errorCode: 'SHOULD_NOT_APPLY' })
      .expect(200);
    expect(duplicate.body.status).toBe('SUCCEEDED');

    const operations = await admin.get('/api/admin/operations').expect(200);
    expect(operations.body.items[0].status).toBe('SUCCEEDED');

    // Maintenance mode is admin-managed and survives heartbeat updates.
    const maintenance = await patch(admin, `/api/admin/servers/${serverId}`, {
      maintenanceMode: true,
    }).expect(200);
    expect(maintenance.body.maintenanceMode).toBe(true);
    const heartbeatInMaintenance = await request(server as never)
      .post('/api/agent/heartbeat')
      .set(signature(credential))
      .send({ agentVersion: '0.1.0-test', capabilities })
      .expect(200);
    expect(heartbeatInMaintenance.body.maintenanceMode).toBe(true);

    // Revocation invalidates the credential immediately.
    await post(admin, `/api/admin/servers/${serverId}/revoke-agent`, {}).expect(201);
    await request(server as never)
      .post('/api/agent/heartbeat')
      .set(signature(credential))
      .send({ agentVersion: '0.1.0-test', capabilities })
      .expect(401);

    const offline = await admin.get(`/api/admin/servers/${serverId}`).expect(200);
    expect(offline.body.status).toBe('OFFLINE');

    // Stale heartbeat detection marks an online server offline.
    const health = app.get(ServerHealthService);
    await prisma.infrastructureServer.update({
      where: { id: serverId },
      data: { status: 'ONLINE', lastHeartbeatAt: new Date(Date.now() - 5 * 60 * 1000) },
    });
    const marked = await health.markStaleServers();
    expect(marked).toBeGreaterThanOrEqual(1);
    const stale = await admin.get(`/api/admin/servers/${serverId}`).expect(200);
    expect(stale.body.status).toBe('OFFLINE');

    await del(admin, `/api/admin/servers/${serverId}`).expect(200);
    await admin.get(`/api/admin/servers/${serverId}`).expect(404);
    expect(workspaceId).toBeTruthy();
  });

  it('excludes offline/maintenance/capacity-exhausted servers from placement', async () => {
    const created = await post(admin, '/api/admin/servers', {
      name: 'Schedulable',
      hostname: 'schedulable.example.test',
      cpuCores: 4,
      memoryMb: 4096,
      diskMb: 50000,
      roles: ['APPLICATION'],
    }).expect(201);
    const serverId = created.body.id as string;
    const token = await post(admin, `/api/admin/servers/${serverId}/enrollment-tokens`, {}).expect(
      201,
    );
    await request(server as never)
      .post('/api/agent/enroll')
      .send({ token: token.body.token, protocolVersion: 1, capabilities })
      .expect(201);

    const eligible = await admin
      .get('/api/admin/servers/eligible?cpuMillicores=1000&memoryMb=1024&role=APPLICATION')
      .expect(200);
    expect(eligible.body.items.some((item: { id: string }) => item.id === serverId)).toBe(true);

    await patch(admin, `/api/admin/servers/${serverId}`, { maintenanceMode: true }).expect(200);
    const maintenance = await admin
      .get('/api/admin/servers/eligible?cpuMillicores=1000&memoryMb=1024&role=APPLICATION')
      .expect(200);
    expect(maintenance.body.items.some((item: { id: string }) => item.id === serverId)).toBe(false);

    await prisma.infrastructureServer.update({
      where: { id: serverId },
      data: {
        maintenanceMode: false,
        status: 'ONLINE',
        reservedCpuMillicores: 7500,
        reservedMemoryMb: 15000,
      },
    });
    const exhausted = await admin
      .get('/api/admin/servers/eligible?cpuMillicores=1000&memoryMb=512')
      .expect(200);
    expect(exhausted.body.items.some((item: { id: string }) => item.id === serverId)).toBe(false);

    await prisma.infrastructureServer.update({
      where: { id: serverId },
      data: { status: 'OFFLINE', reservedCpuMillicores: 0, reservedMemoryMb: 0 },
    });
    const offline = await admin
      .get('/api/admin/servers/eligible?cpuMillicores=1000&memoryMb=512')
      .expect(200);
    expect(offline.body.items.some((item: { id: string }) => item.id === serverId)).toBe(false);
  });

  it('retries timed-out operations up to maxAttempts and then fails them', async () => {
    const sweeper = app.get(OperationSweeperService);
    const staleStart = new Date(Date.now() - 20 * 60 * 1000);
    const retryable = await prisma.operation.create({
      data: {
        type: 'AGENT_PROBE',
        status: 'RUNNING',
        targetType: 'infrastructure_server',
        idempotencyKey: `timeout-retry-${Date.now()}`,
        correlationId: `corr-${Date.now()}`,
        attempts: 1,
        maxAttempts: 3,
        startedAt: staleStart,
      },
    });
    const result = await sweeper.sweep(new Date());
    expect(result.retried).toBeGreaterThanOrEqual(1);
    const retried = await prisma.operation.findUniqueOrThrow({ where: { id: retryable.id } });
    expect(retried.status).toBe('PENDING');

    const exhausted = await prisma.operation.create({
      data: {
        type: 'AGENT_PROBE',
        status: 'RUNNING',
        targetType: 'infrastructure_server',
        idempotencyKey: `timeout-fail-${Date.now()}`,
        correlationId: `corr-fail-${Date.now()}`,
        attempts: 3,
        maxAttempts: 3,
        startedAt: staleStart,
      },
    });
    await sweeper.sweep(new Date());
    const failed = await prisma.operation.findUniqueOrThrow({ where: { id: exhausted.id } });
    expect(failed.status).toBe('FAILED');
    expect(failed.errorCode).toBe('OPERATION_TIMEOUT');
  });

  it('denies infrastructure APIs to non-platform-admins', async () => {
    const regularAgent = agentFor({ app, prisma, server } as never);
    await registerUser(regularAgent, { email: uniqueEmail('regular-user') });
    const denied = await regularAgent.get('/api/admin/servers').expect(403);
    expect(denied.body.error.code).toBe('ADMIN_REQUIRED');
    await regularAgent.get('/api/admin/operations').expect(403);
  });

  it('rejects invalid enrollment tokens and offline probes', async () => {
    await request(server as never)
      .post('/api/agent/enroll')
      .send({
        token: 'agte_invalid_token_value_that_is_long_enough',
        protocolVersion: 1,
        capabilities,
      })
      .expect(401);

    const created = await post(admin, '/api/admin/servers', {
      name: 'Offline server',
      hostname: 'offline.example.test',
      cpuCores: 2,
      memoryMb: 2048,
      diskMb: 20000,
      roles: ['APPLICATION'],
    }).expect(201);
    const probe = await post(admin, `/api/admin/servers/${created.body.id}/probe`, {}).expect(409);
    expect(probe.body.error.code).toBe('SERVER_OFFLINE');

    await admin.get(`/api/admin/servers/${created.body.id}`).expect(200);
  });
});
