import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Agent } from 'supertest';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PrismaService } from '../src/prisma/prisma.module';
import { BackupsService } from '../src/backups/backups.service';
import { BackupResultService } from '../src/backups/backup-result.service';
import {
  agentFor,
  createTestApp,
  patch,
  post,
  put,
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
  return `backup-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}
function signature(credential: string) {
  return {
    Authorization: `Bearer ${credential}`,
    'x-agent-timestamp': String(Date.now()),
    'x-agent-nonce': nonce(),
  };
}

describe('Backups', () => {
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
    const registered = await registerUser(owner, { email: uniqueEmail('backup-owner') });
    workspaceId = registered.workspaceId;
    const project = await post(owner, `/api/workspaces/${workspaceId}/projects`, {
      name: 'Backup project',
    }).expect(201);
    projectId = project.body.id as string;
    const environmentId = project.body.environments[0].id as string;

    const adminAccount = await registerUser(admin, { email: uniqueEmail('backup-admin') });
    await prisma.user.update({
      where: { id: adminAccount.userId },
      data: { isPlatformAdmin: true },
    });
    const server = await post(admin, '/api/admin/servers', {
      name: 'Backup host',
      hostname: `backup-${Date.now()}.example.test`,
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
        name: 'Postgres',
        image: 'postgres:16.6-alpine',
        cpuMillicores: 100,
        memoryMb: 128,
        internalPort: 5432,
      },
    ).expect(201);
    serviceId = service.body.id as string;
    const createOp = await request(httpServer as never)
      .get('/api/agent/operations/next')
      .set(signature(agentCredential))
      .expect(200);
    await request(httpServer as never)
      .post(`/api/agent/operations/${createOp.body.id}/result`)
      .set(signature(agentCredential))
      .send({ status: 'SUCCEEDED', result: { containerId: 'pg-container' } })
      .expect(200);
    await prisma.service.update({
      where: { id: serviceId },
      data: {
        containerId: 'pg-container',
        containerName: `abarhost-svc-${serviceId}`,
        runtimeStatus: 'RUNNING',
      },
    });
  });

  async function runBackup() {
    const created = await post(
      owner,
      `/api/workspaces/${workspaceId}/projects/${projectId}/services/${serviceId}/backups`,
      {},
    ).expect(201);
    const operation = await request(httpServer as never)
      .get('/api/agent/operations/next')
      .set(signature(agentCredential))
      .expect(200);
    expect(operation.body.type).toBe('CREATE_BACKUP');
    expect(operation.body.payload.strategy).toBe('NATIVE_LOGICAL');
    expect(operation.body.payload.encryptionKey.length).toBeGreaterThan(20);
    await request(httpServer as never)
      .post(`/api/agent/operations/${operation.body.id}/result`)
      .set(signature(agentCredential))
      .send({
        status: 'SUCCEEDED',
        result: { sizeBytes: 1024, checksum: 'abc123' },
      })
      .expect(200);
    return created.body.id as string;
  }

  it('creates a backup, records integrity metadata and restores it', async () => {
    const backupId = await runBackup();
    const list = await owner
      .get(`/api/workspaces/${workspaceId}/projects/${projectId}/services/${serviceId}/backups`)
      .expect(200);
    expect(list.body.items[0].status).toBe('SUCCEEDED');
    expect(list.body.items[0].sizeBytes).toBe('1024');
    expect(list.body.items[0].checksum).toBe('abc123');
    expect(list.body.summary.totalBytes).toBe('1024');

    const restore = await post(
      owner,
      `/api/workspaces/${workspaceId}/projects/${projectId}/services/${serviceId}/backups/${backupId}/restore`,
      {},
    ).expect(201);
    const operation = await request(httpServer as never)
      .get('/api/agent/operations/next')
      .set(signature(agentCredential))
      .expect(200);
    expect(operation.body.type).toBe('RESTORE_BACKUP');
    expect(operation.body.payload.restoreId).toBe(restore.body.id);
    expect(operation.body.payload.checksum).toBe('abc123');
    await request(httpServer as never)
      .post(`/api/agent/operations/${operation.body.id}/result`)
      .set(signature(agentCredential))
      .send({ status: 'SUCCEEDED', result: { restoreId: restore.body.id } })
      .expect(200);
    const restored = await prisma.backupRestore.findUniqueOrThrow({
      where: { id: restore.body.id },
    });
    expect(restored.status).toBe('SUCCEEDED');
    const backup = await prisma.backup.findUniqueOrThrow({ where: { id: backupId } });
    expect(backup.restoreCount).toBe(1);
  });

  it('denies cross-tenant backup and restore access', async () => {
    const backupId = await runBackup();
    await registerUser(other, { email: uniqueEmail('backup-other') });
    const otherWorkspace = (await other.get('/api/auth/me').expect(200)).body.workspaces[0].id;
    const hidden = await other
      .get(`/api/workspaces/${otherWorkspace}/projects/${projectId}/services/${serviceId}/backups`)
      .expect(200);
    expect(hidden.body.items).toHaveLength(0);
    await post(
      other,
      `/api/workspaces/${otherWorkspace}/projects/${projectId}/services/${serviceId}/backups/${backupId}/restore`,
      {},
    ).expect(404);
  });

  it('schedules a policy and enqueues a backup when due', async () => {
    const policy = await put(
      owner,
      `/api/workspaces/${workspaceId}/projects/${projectId}/services/${serviceId}/backups/policy`,
      { enabled: true, intervalHours: 6, retentionDays: 7, maxBackups: 3 },
    ).expect(200);
    expect(policy.body.nextRunAt).toBeTruthy();
    await prisma.backupPolicy.update({
      where: { serviceId },
      data: { nextRunAt: new Date(Date.now() - 1000) },
    });
    const service = app.get(BackupsService);
    const result = await service.runDuePolicies();
    expect(result.started).toBe(1);
    const operation = await prisma.operation.findFirst({
      where: { type: 'CREATE_BACKUP', status: 'PENDING' },
    });
    expect(operation).not.toBeNull();
  });

  it('creates a new service and a pending restore for restore-to-new', async () => {
    const backupId = await runBackup();
    const response = await post(
      owner,
      `/api/workspaces/${workspaceId}/projects/${projectId}/services/${serviceId}/backups/${backupId}/restore-new`,
      {},
    ).expect(201);
    expect(response.body.service.id).not.toBe(serviceId);
    expect(response.body.restore.status).toBe('PENDING');
    const target = await prisma.service.findUniqueOrThrow({
      where: { id: response.body.restore.targetServiceId },
    });
    expect(target.name).toContain('Postgres restore');
  });

  it('calculates storage cost in integer IRR', async () => {
    app.get(ConfigService).set('BACKUP_COST_IRR_PER_GB_MONTH', '500000');
    await prisma.backup.create({
      data: {
        workspaceId,
        serviceId,
        status: 'SUCCEEDED',
        strategy: 'NATIVE_LOGICAL',
        sizeBytes: 1024n * 1024n * 1024n,
        completedAt: new Date(),
      },
    });
    const list = await owner
      .get(`/api/workspaces/${workspaceId}/projects/${projectId}/services/${serviceId}/backups`)
      .expect(200);
    expect(list.body.summary.totalBytes).toBe('1073741824');
    expect(list.body.summary.monthlyCostIrr).toBe(500000);
    expect(list.body.summary.currency).toBe('IRR');
  });

  it('applies retention by maximum copies', async () => {
    await runBackup();
    await runBackup();
    await runBackup();
    await prisma.backupPolicy.create({
      data: {
        workspaceId,
        serviceId,
        enabled: true,
        intervalHours: 24,
        retentionDays: 14,
        maxBackups: 1,
      },
    });
    const results = app.get(BackupResultService);
    const removed = await results.applyRetention(serviceId, workspaceId);
    expect(removed).toBeGreaterThanOrEqual(2);
    const succeeded = await prisma.backup.count({ where: { serviceId, status: 'SUCCEEDED' } });
    expect(succeeded).toBe(1);
    const deleted = await prisma.backup.count({ where: { serviceId, status: 'DELETED' } });
    expect(deleted).toBeGreaterThanOrEqual(2);
  });
});
