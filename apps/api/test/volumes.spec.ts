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

const quotaCapabilities = {
  cpuCores: 4,
  memoryMb: 4096,
  diskMb: 50000,
  arch: 'arm64',
  os: 'linux/arm64',
  agentVersion: '0.1.0-test',
  quotaBackend: 'loopback-ext4',
};
const noQuotaCapabilities = { ...quotaCapabilities, quotaBackend: 'unsupported' };

function nonce(): string {
  return `vol-nonce-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}
function signature(credential: string) {
  return {
    Authorization: `Bearer ${credential}`,
    'x-agent-timestamp': String(Date.now()),
    'x-agent-nonce': nonce(),
  };
}

describe('Persistent volumes with quota backend', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let httpServer: unknown;
  let owner: Agent;
  let admin: Agent;
  let workspaceId: string;
  let projectId: string;
  let environmentId: string;
  let serviceId: string;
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
    const registered = await registerUser(owner, { email: uniqueEmail('vol-owner') });
    workspaceId = registered.workspaceId;
    const project = await post(owner, `/api/workspaces/${workspaceId}/projects`, {
      name: 'Volume project',
    }).expect(201);
    projectId = project.body.id as string;
    environmentId = project.body.environments[0].id as string;
    const adminAccount = await registerUser(admin, { email: uniqueEmail('vol-admin') });
    await prisma.user.update({
      where: { id: adminAccount.userId },
      data: { isPlatformAdmin: true },
    });
    const server = await post(admin, '/api/admin/servers', {
      name: 'Volume host',
      hostname: 'volumes.example.test',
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
      .send({ token: token.body.token, protocolVersion: 1, capabilities: quotaCapabilities })
      .expect(201);
    agentCredential = enrolled.body.credential as string;

    const service = await post(
      owner,
      `/api/workspaces/${workspaceId}/projects/${projectId}/environments/${environmentId}/services`,
      {
        name: 'Volume service',
        image: 'nginxinc/nginx-unprivileged:alpine',
        cpuMillicores: 250,
        memoryMb: 128,
        internalPort: 8080,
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
      .send({
        status: 'SUCCEEDED',
        result: { containerId: 'volume-container', state: 'running', configVersion: 1 },
      })
      .expect(200);
  });

  function createVolume(body?: Record<string, unknown>) {
    return post(owner, `/api/workspaces/${workspaceId}/volumes`, {
      serviceId,
      name: 'data',
      sizeMb: 1024,
      mountPath: '/data',
      ...body,
    });
  }

  it('provisions a quota-backed volume, exposes its mount and deletes it after detach', async () => {
    const created = await createVolume().expect(201);
    expect(created.body.status).toBe('CREATING');
    const volumeId = created.body.id as string;
    const operationId = created.body.operationId as string;
    const server = await prisma.infrastructureServer.findUniqueOrThrow({ where: { id: serverId } });
    expect(server.reservedDiskMb).toBe(1024);

    const op = await request(httpServer as never)
      .get('/api/agent/operations/next')
      .set(signature(agentCredential))
      .expect(200);
    expect(op.body.id).toBe(operationId);
    expect(op.body.type).toBe('CREATE_VOLUME');
    await request(httpServer as never)
      .post(`/api/agent/operations/${operationId}/result`)
      .set(signature(agentCredential))
      .send({
        status: 'SUCCEEDED',
        result: { mountPath: `/var/lib/abarhost/volumes/${workspaceId}/${volumeId}` },
      })
      .expect(200);

    const list = await owner
      .get(`/api/workspaces/${workspaceId}/volumes?serviceId=${serviceId}`)
      .expect(200);
    expect(list.body.items[0].status).toBe('READY');
    expect(list.body.items[0].sizeMb).toBe(1024);

    const config = await request(httpServer as never)
      .get(`/api/agent/services/${serviceId}/container-config`)
      .set(signature(agentCredential))
      .expect(200);
    expect(config.body.volumes).toHaveLength(1);
    expect(config.body.volumes[0].source).toContain(
      `/var/lib/abarhost/volumes/${workspaceId}/${volumeId}`,
    );
    expect(config.body.volumes[0].destination).toBe('/data');

    const unsafe = await owner
      .get(`/api/workspaces/${workspaceId}/volumes/${volumeId}/files?path=../escape`)
      .expect(400);
    expect(unsafe.body.error.code).toBe('VALIDATION_FAILED');

    const listRequest = await owner
      .get(`/api/workspaces/${workspaceId}/volumes/${volumeId}/files`)
      .expect(200);
    const listOp = await request(httpServer as never)
      .get('/api/agent/operations/next')
      .set(signature(agentCredential))
      .expect(200);
    expect(listOp.body.type).toBe('LIST_VOLUME_FILES');
    await request(httpServer as never)
      .post(`/api/agent/operations/${listOp.body.id}/result`)
      .set(signature(agentCredential))
      .send({ status: 'SUCCEEDED', result: { entries: [{ name: 'notes.txt', isDir: false }] } })
      .expect(200);
    const listed = await owner
      .get(
        `/api/workspaces/${workspaceId}/volumes/${volumeId}/files/operations/${listRequest.body.id}`,
      )
      .expect(200);
    expect(listed.body.result.entries[0].name).toBe('notes.txt');

    const writeRequest = await post(
      owner,
      `/api/workspaces/${workspaceId}/volumes/${volumeId}/files`,
      {
        path: 'notes.txt',
        contentBase64: Buffer.from('hello volume').toString('base64'),
      },
    ).expect(201);
    const writeOp = await request(httpServer as never)
      .get('/api/agent/operations/next')
      .set(signature(agentCredential))
      .expect(200);
    expect(writeOp.body.type).toBe('WRITE_VOLUME_FILE');
    expect(writeOp.body.payload.path).toBe('notes.txt');
    await request(httpServer as never)
      .post(`/api/agent/operations/${writeOp.body.id}/result`)
      .set(signature(agentCredential))
      .send({ status: 'SUCCEEDED', result: { ok: true, size: 12 } })
      .expect(200);
    const written = await owner
      .get(
        `/api/workspaces/${workspaceId}/volumes/${volumeId}/files/operations/${writeRequest.body.id}`,
      )
      .expect(200);
    expect(written.body.status).toBe('SUCCEEDED');

    const attachedDelete = await del(
      owner,
      `/api/workspaces/${workspaceId}/volumes/${volumeId}`,
    ).expect(409);
    expect(attachedDelete.body.error.code).toBe('VOLUME_IN_USE');

    const attachedResize = await post(
      owner,
      `/api/workspaces/${workspaceId}/volumes/${volumeId}/resize`,
      { sizeMb: 2048 },
    ).expect(409);
    expect(attachedResize.body.error.code).toBe('VOLUME_IN_USE');

    await post(owner, `/api/workspaces/${workspaceId}/volumes/${volumeId}/detach`, {}).expect(201);
    const detached = await owner.get(`/api/workspaces/${workspaceId}/volumes`).expect(200);
    expect(detached.body.items[0].serviceId).toBeNull();

    const resized = await post(owner, `/api/workspaces/${workspaceId}/volumes/${volumeId}/resize`, {
      sizeMb: 2048,
    }).expect(201);
    expect(resized.body.type).toBe('RESIZE_VOLUME');
    const resizeOp = await request(httpServer as never)
      .get('/api/agent/operations/next')
      .set(signature(agentCredential))
      .expect(200);
    expect(resizeOp.body.id).toBe(resized.body.id);
    expect(resizeOp.body.type).toBe('RESIZE_VOLUME');
    await request(httpServer as never)
      .post(`/api/agent/operations/${resized.body.id}/result`)
      .set(signature(agentCredential))
      .send({ status: 'SUCCEEDED', result: { sizeMb: 2048 } })
      .expect(200);
    const grown = await owner.get(`/api/workspaces/${workspaceId}/volumes`).expect(200);
    expect(grown.body.items[0].sizeMb).toBe(2048);
    expect(grown.body.items[0].status).toBe('READY');
    const expandedServer = await prisma.infrastructureServer.findUniqueOrThrow({
      where: { id: serverId },
    });
    expect(expandedServer.reservedDiskMb).toBe(2048);

    const shrink = await post(owner, `/api/workspaces/${workspaceId}/volumes/${volumeId}/resize`, {
      sizeMb: 1024,
    }).expect(400);
    expect(shrink.body.error.code).toBe('VALIDATION_FAILED');

    const deletion = await del(owner, `/api/workspaces/${workspaceId}/volumes/${volumeId}`).expect(
      200,
    );
    const deleteOp = await request(httpServer as never)
      .get('/api/agent/operations/next')
      .set(signature(agentCredential))
      .expect(200);
    expect(deleteOp.body.id).toBe(deletion.body.id);
    expect(deleteOp.body.type).toBe('DELETE_VOLUME');
    await request(httpServer as never)
      .post(`/api/agent/operations/${deletion.body.id}/result`)
      .set(signature(agentCredential))
      .send({ status: 'SUCCEEDED', result: { removed: true } })
      .expect(200);
    const empty = await owner.get(`/api/workspaces/${workspaceId}/volumes`).expect(200);
    expect(empty.body.items).toHaveLength(0);
    const after = await prisma.infrastructureServer.findUniqueOrThrow({ where: { id: serverId } });
    expect(after.reservedDiskMb).toBe(0);
  });

  it('rejects volume creation when the server lacks a quota backend and enforces tenancy', async () => {
    const server = await post(admin, '/api/admin/servers', {
      name: 'No-quota host',
      hostname: 'no-quota.example.test',
      cpuCores: 2,
      memoryMb: 2048,
      diskMb: 20000,
      roles: ['APPLICATION'],
    }).expect(201);
    const token = await post(
      admin,
      `/api/admin/servers/${server.body.id}/enrollment-tokens`,
      {},
    ).expect(201);
    const credential = (
      await request(httpServer as never)
        .post('/api/agent/enroll')
        .send({ token: token.body.token, protocolVersion: 1, capabilities: noQuotaCapabilities })
        .expect(201)
    ).body.credential as string;
    const service = await post(
      owner,
      `/api/workspaces/${workspaceId}/projects/${projectId}/environments/${environmentId}/services`,
      {
        name: 'No quota service',
        image: 'nginxinc/nginx-unprivileged:alpine',
        cpuMillicores: 100,
        memoryMb: 128,
      },
    ).expect(201);
    // Place it manually on the no-quota server by moving the service.
    await prisma.service.update({
      where: { id: service.body.id },
      data: { serverId: server.body.id },
    });
    const denied = await post(owner, `/api/workspaces/${workspaceId}/volumes`, {
      serviceId: service.body.id,
      name: 'data',
      sizeMb: 128,
      mountPath: '/data',
    }).expect(409);
    expect(denied.body.error.code).toBe('QUOTA_UNSUPPORTED');
    expect(credential).toBeTruthy();

    const other = agentFor({ app, prisma, server: httpServer } as never);
    await registerUser(other, { email: uniqueEmail('vol-other') });
    await other.get(`/api/workspaces/${workspaceId}/volumes`).expect(404);
  });
});
