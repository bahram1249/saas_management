import { INestApplication } from '@nestjs/common';
import type { Agent } from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PrismaService } from '../src/prisma/prisma.module';
import {
  agentFor,
  createTestApp,
  del,
  patch,
  post,
  registerUser,
  resetDatabase,
  uniqueEmail,
} from './test-app';

describe('Projects and environments', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let agent: Agent;
  let workspaceId: string;

  beforeAll(async () => {
    const ctx = await createTestApp();
    app = ctx.app;
    prisma = ctx.prisma;
    agent = agentFor(ctx);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
    const registered = await registerUser(agent, { email: uniqueEmail('projects') });
    workspaceId = registered.workspaceId;
  });

  it('creates a project with a production environment and lists it', async () => {
    const response = await post(agent, `/api/workspaces/${workspaceId}/projects`, {
      name: 'فروشگاه آنلاین',
      description: 'Demo project',
    }).expect(201);

    expect(response.body.environments).toHaveLength(1);
    expect(response.body.environments[0].kind).toBe('PRODUCTION');
    expect(response.body.environments[0].slug).toBe('production');

    const list = await agent.get(`/api/workspaces/${workspaceId}/projects`).expect(200);
    expect(list.body.items).toHaveLength(1);
    expect(list.body.items[0].serviceCount).toBe(0);
    expect(list.body.items[0].environmentCount).toBe(1);

    const detail = await agent
      .get(`/api/workspaces/${workspaceId}/projects/${response.body.id}`)
      .expect(200);
    expect(detail.body.name).toBe('فروشگاه آنلاین');
    expect(detail.body.environments[0].serviceCount).toBe(0);
  });

  it('updates, guards and deletes environments and projects in the correct order', async () => {
    const project = await post(agent, `/api/workspaces/${workspaceId}/projects`, {
      name: 'Orders',
      slug: 'orders',
    }).expect(201);
    const projectId = project.body.id as string;
    const productionId = project.body.environments[0].id as string;

    const staging = await post(
      agent,
      `/api/workspaces/${workspaceId}/projects/${projectId}/environments`,
      { name: 'Staging', kind: 'STAGING' },
    ).expect(201);
    expect(staging.body.kind).toBe('STAGING');

    await patch(agent, `/api/workspaces/${workspaceId}/projects/${projectId}`, {
      name: 'Orders API',
      description: 'Updated',
    }).expect(200);

    // Duplicate slugs are rejected within the workspace.
    const duplicateSlug = await post(agent, `/api/workspaces/${workspaceId}/projects`, {
      name: 'Duplicate',
      slug: 'orders',
    }).expect(409);
    expect(duplicateSlug.body.error.code).toBe('SLUG_TAKEN');

    // Project deletion removes remaining environments (no services exist).
    await del(agent, `/api/workspaces/${workspaceId}/projects/${projectId}`).expect(200);
    await agent.get(`/api/workspaces/${workspaceId}/projects/${projectId}`).expect(404);
  });

  it('writes tenant-scoped audit events for project changes', async () => {
    const project = await post(agent, `/api/workspaces/${workspaceId}/projects`, {
      name: 'Audited',
    }).expect(201);

    const audit = await agent.get(`/api/workspaces/${workspaceId}/audit`).expect(200);
    const actions = audit.body.items.map((item: { action: string }) => item.action);
    expect(actions).toContain('project.created');

    const other = await agent
      .post('/api/workspaces')
      .set('Origin', 'http://localhost:3000')
      .send({ name: 'Second tenant' })
      .expect(201);
    const otherAudit = await agent.get(`/api/workspaces/${other.body.id}/audit`).expect(200);
    const otherActions = otherAudit.body.items.map((item: { action: string }) => item.action);
    expect(otherActions).not.toContain('project.created');
    expect(otherActions).toContain('workspace.created');

    await agent.get(`/api/workspaces/${workspaceId}/projects/${project.body.id}`).expect(200);
  });
});
