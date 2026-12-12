import { INestApplication } from '@nestjs/common';
import type { Agent } from 'supertest';
import request from 'supertest';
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

const capabilities = {
  cpuCores: 4,
  memoryMb: 4096,
  diskMb: 50000,
  arch: 'arm64',
  os: 'linux/arm64',
  agentVersion: '0.1.0-test',
};

function nonce(): string {
  return `svc-nonce-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

function signature(credential: string) {
  return {
    Authorization: `Bearer ${credential}`,
    'x-agent-timestamp': String(Date.now()),
    'x-agent-nonce': nonce(),
  };
}

describe('Service container lifecycle', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let httpServer: unknown;
  let owner: Agent;
  let admin: Agent;
  let workspaceId: string;
  let projectId: string;
  let environmentId: string;
  let serverId: string;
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
    const registered = await registerUser(owner, { email: uniqueEmail('service-owner') });
    workspaceId = registered.workspaceId;
    const project = await post(owner, `/api/workspaces/${workspaceId}/projects`, {
      name: 'Container project',
    }).expect(201);
    projectId = project.body.id as string;
    environmentId = project.body.environments[0].id as string;

    const adminRegistered = await registerUser(admin, { email: uniqueEmail('service-admin') });
    await prisma.user.update({
      where: { id: adminRegistered.userId },
      data: { isPlatformAdmin: true },
    });
    const server = await post(admin, '/api/admin/servers', {
      name: 'Container host',
      hostname: 'containers.example.test',
      cpuCores: 4,
      memoryMb: 4096,
      diskMb: 50000,
      roles: ['APPLICATION'],
    }).expect(201);
    serverId = server.body.id as string;
    const token = await post(admin, `/api/admin/servers/${serverId}/enrollment-tokens`, {}).expect(
      201,
    );
    const enrolled = await request(httpServer as never)
      .post('/api/agent/enroll')
      .send({ token: token.body.token, protocolVersion: 1, capabilities })
      .expect(201);
    agentCredential = enrolled.body.credential as string;
  });

  function createService(body?: Record<string, unknown>) {
    return post(
      owner,
      `/api/workspaces/${workspaceId}/projects/${projectId}/environments/${environmentId}/services`,
      {
        name: 'Web',
        image: 'nginx:alpine',
        cpuMillicores: 500,
        memoryMb: 256,
        internalPort: 80,
        ...body,
      },
    );
  }

  async function pollOperation(): Promise<Record<string, unknown>> {
    const response = await request(httpServer as never)
      .get('/api/agent/operations/next')
      .set(signature(agentCredential))
      .expect(200);
    return response.body as Record<string, unknown>;
  }

  async function reportResult(operationId: string, body: Record<string, unknown>) {
    return request(httpServer as never)
      .post(`/api/agent/operations/${operationId}/result`)
      .set(signature(agentCredential))
      .send(body)
      .expect(200);
  }

  it('provisions, starts, stops, reconciles and deletes a service with capacity reservation', async () => {
    const created = await createService().expect(201);
    expect(created.body.runtimeStatus).toBe('PROVISIONING');
    expect(created.body.containerName).toMatch(/^abarhost-svc-/);
    const serviceId = created.body.id as string;
    const operationId = created.body.operationId as string;

    const server = await prisma.infrastructureServer.findUniqueOrThrow({ where: { id: serverId } });
    expect(server.reservedCpuMillicores).toBe(500);
    expect(server.reservedMemoryMb).toBe(256);

    const operation = await pollOperation();
    expect(operation.id).toBe(operationId);
    expect(operation.type).toBe('CREATE_SERVICE');
    const payload = operation.payload as Record<string, unknown>;
    expect(payload.image).toBe('nginx:alpine');
    expect(payload.containerName).toBe(created.body.containerName);

    await reportResult(operationId, {
      status: 'SUCCEEDED',
      result: { containerId: 'container-123', state: 'running' },
    });
    const running = await owner
      .get(`/api/workspaces/${workspaceId}/projects/${projectId}/services/${serviceId}`)
      .expect(200);
    expect(running.body.runtimeStatus).toBe('RUNNING');
    expect(running.body.containerId).toBe('container-123');

    // Heartbeat reconciliation reports an exit with a non-zero code.
    await request(httpServer as never)
      .post('/api/agent/heartbeat')
      .set(signature(agentCredential))
      .send({
        agentVersion: '0.1.0-test',
        capabilities,
        containers: [
          {
            serviceId,
            containerId: 'container-123',
            state: 'exited',
            oomKilled: false,
            exitCode: 1,
            restartCount: 0,
          },
        ],
      })
      .expect(200);
    const failed = await owner
      .get(`/api/workspaces/${workspaceId}/projects/${projectId}/services/${serviceId}`)
      .expect(200);
    expect(failed.body.runtimeStatus).toBe('FAILED');

    // Heartbeat reports it running again.
    await request(httpServer as never)
      .post('/api/agent/heartbeat')
      .set(signature(agentCredential))
      .send({
        agentVersion: '0.1.0-test',
        capabilities,
        containers: [
          {
            serviceId,
            containerId: 'container-123',
            state: 'running',
            oomKilled: false,
            exitCode: 0,
            restartCount: 0,
            health: 'healthy',
          },
        ],
      })
      .expect(200);
    const recovered = await owner
      .get(`/api/workspaces/${workspaceId}/projects/${projectId}/services/${serviceId}`)
      .expect(200);
    expect(recovered.body.runtimeStatus).toBe('RUNNING');

    // Stop operation.
    const stop = await post(
      owner,
      `/api/workspaces/${workspaceId}/projects/${projectId}/services/${serviceId}/stop`,
      {},
    ).expect(201);
    const stopOp = await pollOperation();
    expect(stopOp.id).toBe(stop.body.id);
    await reportResult(stop.body.id as string, { status: 'SUCCEEDED', result: {} });
    const stopped = await owner
      .get(`/api/workspaces/${workspaceId}/projects/${projectId}/services/${serviceId}`)
      .expect(200);
    expect(stopped.body.runtimeStatus).toBe('STOPPED');

    // Delete operation releases capacity and hides the service.
    const remove = await post(
      owner,
      `/api/workspaces/${workspaceId}/projects/${projectId}/services/${serviceId}/delete`,
      {},
    ).expect(201);
    const deleteOp = await pollOperation();
    expect(deleteOp.id).toBe(remove.body.id);
    await reportResult(remove.body.id as string, { status: 'SUCCEEDED', result: {} });
    await owner
      .get(`/api/workspaces/${workspaceId}/projects/${projectId}/services/${serviceId}`)
      .expect(404);
    const after = await prisma.infrastructureServer.findUniqueOrThrow({ where: { id: serverId } });
    expect(after.reservedCpuMillicores).toBe(0);
    expect(after.reservedMemoryMb).toBe(0);
    const listed = await owner
      .get(`/api/workspaces/${workspaceId}/projects/${projectId}/services`)
      .expect(200);
    expect(listed.body.items).toHaveLength(0);

    // Deleted services no longer count toward environment/project totals and
    // explicitly deleting the now-empty project cleans up soft-deleted rows.
    const projectDetail = await owner
      .get(`/api/workspaces/${workspaceId}/projects/${projectId}`)
      .expect(200);
    expect(projectDetail.body.serviceCount).toBe(0);
    expect(projectDetail.body.environments[0].serviceCount).toBe(0);
    await del(owner, `/api/workspaces/${workspaceId}/projects/${projectId}`).expect(200);
  });

  it('rejects over-capacity provisioning and enforces tenant/role boundaries', async () => {
    await createService({ name: 'Big', cpuMillicores: 3000, memoryMb: 3000 }).expect(201);
    const second = await createService({
      name: 'Too big',
      cpuMillicores: 2000,
      memoryMb: 2000,
    }).expect(409);
    expect(second.body.error.code).toBe('NO_CAPACITY');

    // A second tenant cannot read or control the service.
    const other = agentFor({ app, prisma, server: httpServer } as never);
    await registerUser(other, { email: uniqueEmail('other-tenant') });
    await other.get(`/api/workspaces/${workspaceId}/projects/${projectId}/services`).expect(404);

    // Viewer cannot create or control.
    const viewer = agentFor({ app, prisma, server: httpServer } as never);
    const viewerEmail = uniqueEmail('viewer');
    await registerUser(viewer, { email: viewerEmail });
    const invite = await post(owner, `/api/workspaces/${workspaceId}/invitations`, {
      email: viewerEmail,
      role: 'VIEWER',
    }).expect(201);
    await viewer
      .post(`/api/invitations/${invite.body.acceptToken}/accept`)
      .set('Origin', 'http://localhost:3000')
      .expect(201);
    const denied = await post(
      viewer,
      `/api/workspaces/${workspaceId}/projects/${projectId}/environments/${environmentId}/services`,
      { name: 'Viewer service', image: 'nginx:alpine', cpuMillicores: 100, memoryMb: 128 },
    ).expect(403);
    expect(denied.body.error.code).toBe('WORKSPACE_ROLE_REQUIRED');
  });

  it('marks the service failed when the agent reports a provisioning failure', async () => {
    const created = await createService({
      name: 'Broken image',
      image: 'example.invalid/missing:1',
    }).expect(201);
    const serviceId = created.body.id as string;
    const operation = await pollOperation();
    await reportResult(operation.id as string, {
      status: 'FAILED',
      errorCode: 'IMAGE_PULL_FAILED',
      errorMessage: 'manifest unknown',
    });
    const failed = await owner
      .get(`/api/workspaces/${workspaceId}/projects/${projectId}/services/${serviceId}`)
      .expect(200);
    expect(failed.body.runtimeStatus).toBe('FAILED');
    expect(failed.body.lastError).toContain('manifest unknown');
  });

  it('rejects invalid images and prevents concurrent operations', async () => {
    const invalid = await createService({ image: 'nginx; rm -rf /' }).expect(400);
    expect(invalid.body.error.code).toBe('VALIDATION_FAILED');

    const created = await createService({ name: 'Serial' }).expect(201);
    const serviceId = created.body.id as string;
    const createOperation = await pollOperation();
    await reportResult(createOperation.id as string, {
      status: 'SUCCEEDED',
      result: { containerId: 'serial-container', state: 'running' },
    });
    await post(
      owner,
      `/api/workspaces/${workspaceId}/projects/${projectId}/services/${serviceId}/start`,
      {},
    ).expect(201);
    const concurrent = await post(
      owner,
      `/api/workspaces/${workspaceId}/projects/${projectId}/services/${serviceId}/restart`,
      {},
    ).expect(409);
    expect(concurrent.body.error.code).toBe('OPERATION_IN_PROGRESS');
  });
});
