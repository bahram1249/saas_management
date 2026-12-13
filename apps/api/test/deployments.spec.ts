import { INestApplication } from '@nestjs/common';
import type { Agent } from 'supertest';
import request from 'supertest';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as tar from 'tar';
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
  return `dep-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}
function signature(credential: string) {
  return {
    Authorization: `Bearer ${credential}`,
    'x-agent-timestamp': String(Date.now()),
    'x-agent-nonce': nonce(),
  };
}

describe('Deployments', () => {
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
  let archiveBase64: string;
  let tempDir: string;

  beforeAll(async () => {
    const ctx = await createTestApp();
    app = ctx.app;
    prisma = ctx.prisma;
    httpServer = ctx.server;
    owner = agentFor(ctx);
    admin = agentFor(ctx);
    tempDir = await mkdtemp(join(tmpdir(), 'abarhost-deploy-'));
    await writeFile(join(tempDir, 'Dockerfile'), 'FROM scratch\nCOPY app.txt /app.txt\n');
    await writeFile(join(tempDir, 'app.txt'), 'hello');
    const archive = join(tempDir, 'source.tar.gz');
    await tar.c({ gzip: true, cwd: tempDir, file: archive }, ['Dockerfile', 'app.txt']);
    archiveBase64 = (await import('node:fs/promises').then((fs) => fs.readFile(archive))).toString(
      'base64',
    );
  });

  afterAll(async () => {
    await rm(tempDir, { recursive: true, force: true });
    await app.close();
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
    const registered = await registerUser(owner, { email: uniqueEmail('deploy-owner') });
    workspaceId = registered.workspaceId;
    const project = await post(owner, `/api/workspaces/${workspaceId}/projects`, {
      name: 'Deploy project',
    }).expect(201);
    projectId = project.body.id as string;
    environmentId = project.body.environments[0].id as string;

    const adminAccount = await registerUser(admin, { email: uniqueEmail('deploy-admin') });
    await prisma.user.update({
      where: { id: adminAccount.userId },
      data: { isPlatformAdmin: true },
    });
    const server = await post(admin, '/api/admin/servers', {
      name: 'Deploy host',
      hostname: `deploy-${Date.now()}.example.test`,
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
        name: 'Deployable',
        image: 'nginx:1.27-alpine',
        cpuMillicores: 100,
        memoryMb: 128,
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
      .send({ status: 'SUCCEEDED', result: { containerId: 'deploy-container', state: 'running' } })
      .expect(200);
  });

  it('builds a source archive and applies the resulting image', async () => {
    const created = await post(
      owner,
      `/api/workspaces/${workspaceId}/projects/${projectId}/services/${serviceId}/deployments`,
      { sourceBase64: archiveBase64, sourceName: 'source.tar.gz' },
    ).expect(201);
    expect(created.body.status).toBe('QUEUED');
    const deploymentId = created.body.id as string;

    const concurrent = await post(
      owner,
      `/api/workspaces/${workspaceId}/projects/${projectId}/services/${serviceId}/deployments`,
      { sourceBase64: archiveBase64 },
    ).expect(409);
    expect(concurrent.body.error.code).toBe('DEPLOYMENT_IN_PROGRESS');

    const buildOp = await request(httpServer as never)
      .get('/api/agent/operations/next')
      .set(signature(agentCredential))
      .expect(200);
    expect(buildOp.body.type).toBe('DEPLOY_RELEASE');
    expect(buildOp.body.payload.deploymentId).toBe(deploymentId);

    const source = await request(httpServer as never)
      .get(`/api/agent/deployments/${deploymentId}/source`)
      .set(signature(agentCredential))
      .expect(200);
    expect(source.headers['content-type']).toContain('application/gzip');

    await request(httpServer as never)
      .post(`/api/agent/operations/${buildOp.body.id}/result`)
      .set(signature(agentCredential))
      .send({
        status: 'SUCCEEDED',
        result: {
          buildLog: 'Step 1/2 : FROM scratch\nSuccessfully built',
          imageTag: buildOp.body.payload.imageTag,
          imageDigest: 'sha256:abc',
        },
      })
      .expect(200);

    const verifying = await owner.get(
      `/api/workspaces/${workspaceId}/projects/${projectId}/services/${serviceId}/deployments/${deploymentId}`,
    );
    expect(verifying.status).toBe(200);
    expect(verifying.body.status).toBe('VERIFYING');
    expect(verifying.body.buildLog).toContain('Successfully built');

    const applyOp = await request(httpServer as never)
      .get('/api/agent/operations/next')
      .set(signature(agentCredential))
      .expect(200);
    expect(applyOp.body.type).toBe('APPLY_CONFIG');
    expect(applyOp.body.payload.deploymentId).toBe(deploymentId);
    await request(httpServer as never)
      .post(`/api/agent/operations/${applyOp.body.id}/result`)
      .set(signature(agentCredential))
      .send({ status: 'SUCCEEDED', result: { containerId: 'new-container', state: 'running' } })
      .expect(200);

    const succeeded = await owner
      .get(
        `/api/workspaces/${workspaceId}/projects/${projectId}/services/${serviceId}/deployments/${deploymentId}`,
      )
      .expect(200);
    expect(succeeded.body.status).toBe('SUCCEEDED');
    const service = await prisma.service.findUniqueOrThrow({ where: { id: serviceId } });
    expect(service.currentDeploymentId).toBe(deploymentId);
    expect(service.image).toContain('abarhost-deploy:');
  });

  it('records a failed build and releases the deployment slot', async () => {
    const created = await post(
      owner,
      `/api/workspaces/${workspaceId}/projects/${projectId}/services/${serviceId}/deployments`,
      { sourceBase64: archiveBase64 },
    ).expect(201);
    const buildOp = await request(httpServer as never)
      .get('/api/agent/operations/next')
      .set(signature(agentCredential))
      .expect(200);
    await request(httpServer as never)
      .post(`/api/agent/operations/${buildOp.body.id}/result`)
      .set(signature(agentCredential))
      .send({
        status: 'FAILED',
        result: { buildLog: 'Step 1/2 : FROM scratch\nboom' },
        errorCode: 'BUILD_FAILED',
        errorMessage: 'boom',
      })
      .expect(200);
    const detail = await owner
      .get(
        `/api/workspaces/${workspaceId}/projects/${projectId}/services/${serviceId}/deployments/${created.body.id}`,
      )
      .expect(200);
    expect(detail.body.status).toBe('FAILED');
    expect(detail.body.buildLog).toContain('boom');
    expect(detail.body.errorCode).toBe('BUILD_FAILED');

    const next = await post(
      owner,
      `/api/workspaces/${workspaceId}/projects/${projectId}/services/${serviceId}/deployments`,
      { sourceBase64: archiveBase64 },
    ).expect(201);
    expect(next.body.status).toBe('QUEUED');
  });

  it('generates a Node build context when no Dockerfile is present', async () => {
    const nodeDir = await mkdtemp(join(tmpdir(), 'abarhost-node-'));
    await writeFile(
      join(nodeDir, 'package.json'),
      JSON.stringify({ name: 'demo', scripts: { start: 'node server.js' } }),
    );
    await writeFile(join(nodeDir, 'server.js'), 'console.log("ok")\n');
    const archivePath = join(nodeDir, 'node.tar.gz');
    await tar.c({ gzip: true, cwd: nodeDir, file: archivePath }, ['package.json', 'server.js']);
    const nodeArchive = (
      await import('node:fs/promises').then((fs) => fs.readFile(archivePath))
    ).toString('base64');

    const created = await post(
      owner,
      `/api/workspaces/${workspaceId}/projects/${projectId}/services/${serviceId}/deployments`,
      { sourceBase64: nodeArchive },
    ).expect(201);
    expect(created.body.buildStrategy).toBe('NODE');

    const source = await request(httpServer as never)
      .get(`/api/agent/deployments/${created.body.id}/source`)
      .set(signature(agentCredential))
      .expect(200);
    const stored = join(nodeDir, 'stored.tar.gz');
    await writeFile(stored, source.body as Buffer);
    let dockerfile = false;
    await tar.t({
      file: stored,
      onentry: (entry) => {
        if (entry.path.replace(/^\.\//, '') === 'Dockerfile') dockerfile = true;
      },
    });
    expect(dockerfile).toBe(true);
    await rm(nodeDir, { recursive: true, force: true });
  });

  it('rejects an archive with neither a Dockerfile nor package.json', async () => {
    const emptyDir = await mkdtemp(join(tmpdir(), 'abarhost-empty-'));
    await writeFile(join(emptyDir, 'readme.txt'), 'nothing');
    const archivePath = join(emptyDir, 'empty.tar.gz');
    await tar.c({ gzip: true, cwd: emptyDir, file: archivePath }, ['readme.txt']);
    const payload = (
      await import('node:fs/promises').then((fs) => fs.readFile(archivePath))
    ).toString('base64');
    const rejected = await post(
      owner,
      `/api/workspaces/${workspaceId}/projects/${projectId}/services/${serviceId}/deployments`,
      { sourceBase64: payload },
    ).expect(400);
    expect(rejected.body.error.code).toBe('DEPLOYMENT_SOURCE_UNSAFE');
    await rm(emptyDir, { recursive: true, force: true });
  });

  it('reverts to the previous image when health verification fails', async () => {
    const first = await post(
      owner,
      `/api/workspaces/${workspaceId}/projects/${projectId}/services/${serviceId}/deployments`,
      { sourceBase64: archiveBase64 },
    ).expect(201);
    const buildOne = await request(httpServer as never)
      .get('/api/agent/operations/next')
      .set(signature(agentCredential))
      .expect(200);
    await request(httpServer as never)
      .post(`/api/agent/operations/${buildOne.body.id}/result`)
      .set(signature(agentCredential))
      .send({
        status: 'SUCCEEDED',
        result: { buildLog: 'ok', imageTag: 'abarhost-deploy:one', imageDigest: 'sha256:one' },
      })
      .expect(200);
    const applyOne = await request(httpServer as never)
      .get('/api/agent/operations/next')
      .set(signature(agentCredential))
      .expect(200);
    await request(httpServer as never)
      .post(`/api/agent/operations/${applyOne.body.id}/result`)
      .set(signature(agentCredential))
      .send({ status: 'SUCCEEDED', result: { containerId: 'one', state: 'running' } })
      .expect(200);
    expect(
      (
        await owner.get(
          `/api/workspaces/${workspaceId}/projects/${projectId}/services/${serviceId}/deployments/${first.body.id}`,
        )
      ).body.status,
    ).toBe('SUCCEEDED');

    const second = await post(
      owner,
      `/api/workspaces/${workspaceId}/projects/${projectId}/services/${serviceId}/deployments`,
      { sourceBase64: archiveBase64 },
    ).expect(201);
    const buildTwo = await request(httpServer as never)
      .get('/api/agent/operations/next')
      .set(signature(agentCredential))
      .expect(200);
    await request(httpServer as never)
      .post(`/api/agent/operations/${buildTwo.body.id}/result`)
      .set(signature(agentCredential))
      .send({
        status: 'SUCCEEDED',
        result: { buildLog: 'ok', imageTag: 'abarhost-deploy:two', imageDigest: 'sha256:two' },
      })
      .expect(200);
    const applyTwo = await request(httpServer as never)
      .get('/api/agent/operations/next')
      .set(signature(agentCredential))
      .expect(200);
    await request(httpServer as never)
      .post(`/api/agent/operations/${applyTwo.body.id}/result`)
      .set(signature(agentCredential))
      .send({
        status: 'FAILED',
        errorCode: 'CONTAINER_UNHEALTHY',
        errorMessage: 'health check failed',
      })
      .expect(200);

    const failed = await owner
      .get(
        `/api/workspaces/${workspaceId}/projects/${projectId}/services/${serviceId}/deployments/${second.body.id}`,
      )
      .expect(200);
    expect(failed.body.status).toBe('FAILED');
    expect(failed.body.errorCode).toBe('CONTAINER_START_FAILED');
    const service = await prisma.service.findUniqueOrThrow({ where: { id: serviceId } });
    expect(service.image).toBe('abarhost-deploy:one');
    expect(service.currentDeploymentId).toBe(first.body.id);
    const rollbackOp = await request(httpServer as never)
      .get('/api/agent/operations/next')
      .set(signature(agentCredential))
      .expect(200);
    expect(rollbackOp.body.type).toBe('APPLY_CONFIG');
    expect(rollbackOp.body.payload.reason).toBe('HEALTH_CHECK_ROLLBACK');
    expect(rollbackOp.body.payload.deploymentId).toBeUndefined();
  });

  it('rejects invalid and unsafe archives', async () => {
    const invalid = await post(
      owner,
      `/api/workspaces/${workspaceId}/projects/${projectId}/services/${serviceId}/deployments`,
      { sourceBase64: Buffer.from('not-a-gzip').toString('base64') },
    ).expect(400);
    expect(invalid.body.error.code).toBe('VALIDATION_FAILED');
  });
});
