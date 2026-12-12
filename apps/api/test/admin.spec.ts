import { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Agent } from 'supertest';
import { PrismaService } from '../src/prisma/prisma.module';
import {
  agentFor,
  createTestApp,
  post,
  registerUser,
  resetDatabase,
  uniqueEmail,
} from './test-app';

describe('Platform administration', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let agent: Agent;

  beforeAll(async () => {
    const ctx = await createTestApp();
    app = ctx.app;
    prisma = ctx.prisma;
    agent = agentFor(ctx);
  });

  afterAll(async () => {
    await app.close();
  });

  it('requires the platform admin flag for /admin routes', async () => {
    await resetDatabase(prisma);
    await registerUser(agent, { email: uniqueEmail('regular') });
    const denied = await agent.get('/api/admin/overview').expect(403);
    expect(denied.body.error.code).toBe('ADMIN_REQUIRED');

    await prisma.user.updateMany({ data: { isPlatformAdmin: true } });
    const allowed = await agent.get('/api/admin/overview').expect(200);
    expect(allowed.body.counts.users).toBe(1);
    expect(Array.isArray(allowed.body.recentAudit)).toBe(true);

    const users = await agent.get('/api/admin/users').expect(200);
    expect(users.body.items).toHaveLength(1);
    expect(users.body.items[0].passwordHash).toBeUndefined();
  });

  it('rejects unauthenticated admin access', async () => {
    const response = await post(agent, '/api/auth/login', {
      email: 'nobody@example.test',
      password: 'whatever-pass-1',
    });
    expect(response.status).toBe(401);
  });
});
