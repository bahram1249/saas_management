import { INestApplication } from '@nestjs/common';
import type { Agent } from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PrismaService } from '../src/prisma/prisma.module';
import {
  agentFor,
  createTestApp,
  post,
  registerUser,
  resetDatabase,
  TEST_ORIGIN,
  uniqueEmail,
} from './test-app';

describe('Authentication & CSRF', () => {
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

  beforeEach(async () => {
    await resetDatabase(prisma);
  });

  it('exposes a public health endpoint', async () => {
    const response = await agent.get('/api/health').expect(200);
    expect(response.body.status).toBe('ok');
    expect(response.body.db).toBe('up');
  });

  it('registers a user, sets an httpOnly session cookie and returns the profile', async () => {
    const email = uniqueEmail('owner');
    const response = await post(agent, '/api/auth/register', {
      name: 'سارا',
      email,
      password: 'AbarHost!2345',
    }).expect(201);

    expect(response.body.user.email).toBe(email);
    expect(response.body.user.isPlatformAdmin).toBe(false);
    expect(response.body.workspaces).toHaveLength(1);
    expect(response.body.workspaces[0].role).toBe('OWNER');
    const setCookie = response.headers['set-cookie'];
    expect(String(setCookie)).toContain('abarhost_session=');
    expect(String(setCookie)).toContain('HttpOnly');

    const me = await agent.get('/api/auth/me').expect(200);
    expect(me.body.user.email).toBe(email);
    expect(me.body.workspaces[0].projectCount).toBe(0);
  });

  it('rejects duplicate emails and weak passwords', async () => {
    const email = uniqueEmail('dup');
    await registerUser(agent, { email });

    const duplicate = await post(agent, '/api/auth/register', {
      name: 'Other',
      email,
      password: 'AbarHost!2345',
    }).expect(409);
    expect(duplicate.body.error.code).toBe('EMAIL_TAKEN');

    const weak = await post(agent, '/api/auth/register', {
      name: 'Weak',
      email: uniqueEmail('weak'),
      password: 'short',
    }).expect(400);
    expect(weak.body.error.code).toBe('VALIDATION_FAILED');
  });

  it('returns a generic error for invalid credentials', async () => {
    const email = uniqueEmail('login');
    await registerUser(agent, { email });

    const response = await agent
      .post('/api/auth/login')
      .set('Origin', TEST_ORIGIN)
      .send({ email, password: 'WrongPassword123' })
      .expect(401);
    expect(response.body.error.code).toBe('INVALID_CREDENTIALS');
  });

  it('rejects unsafe cookie-authenticated requests without a trusted origin', async () => {
    const response = await agent
      .post('/api/auth/login')
      .send({ email: 'nobody@example.test', password: 'AbarHost!2345' })
      .expect(403);
    expect(response.body.error.code).toBe('CSRF_ORIGIN_REJECTED');
  });

  it('completes a password reset flow and revokes old sessions', async () => {
    const email = uniqueEmail('reset');
    await registerUser(agent, { email });

    const forgot = await post(agent, '/api/auth/forgot-password', { email }).expect(202);
    expect(typeof forgot.body.devToken).toBe('string');

    const reset = await post(agent, '/api/auth/reset-password', {
      token: forgot.body.devToken,
      password: 'NewPassword!2345',
    }).expect(200);
    expect(reset.body.ok).toBe(true);

    const oldSession = await agent.get('/api/auth/me').expect(401);
    expect(oldSession.body.error.code).toBe('SESSION_EXPIRED');

    await post(agent, '/api/auth/login', { email, password: 'NewPassword!2345' }).expect(200);
    const me = await agent.get('/api/auth/me').expect(200);
    expect(me.body.user.email).toBe(email);
  });

  it('verifies an email once with a hashed single-use token', async () => {
    const email = uniqueEmail('verify');
    const registered = await post(agent, '/api/auth/register', {
      name: 'Verify',
      email,
      password: 'AbarHost!2345',
    }).expect(201);
    expect(registered.body.user.emailVerified).toBe(false);
    expect(typeof registered.body.devVerificationToken).toBe('string');

    const stored = await prisma.emailVerificationToken.findFirstOrThrow({
      where: { user: { email } },
    });
    expect(stored.tokenHash).not.toBe(registered.body.devVerificationToken);
    expect(stored.usedAt).toBeNull();

    const meBefore = await agent.get('/api/auth/me').expect(200);
    expect(meBefore.body.user.emailVerified).toBe(false);

    const verified = await post(agent, '/api/auth/verify-email', {
      token: registered.body.devVerificationToken,
    }).expect(200);
    expect(verified.body.ok).toBe(true);

    const meAfter = await agent.get('/api/auth/me').expect(200);
    expect(meAfter.body.user.emailVerified).toBe(true);

    const reused = await post(agent, '/api/auth/verify-email', {
      token: registered.body.devVerificationToken,
    }).expect(400);
    expect(reused.body.error.code).toBe('EMAIL_VERIFICATION_INVALID');

    const resend = await post(agent, '/api/auth/resend-verification', {}).expect(202);
    expect(resend.body.alreadyVerified).toBe(true);
  });

  it('rotates the verification token on resend and rejects unknown tokens', async () => {
    const email = uniqueEmail('resend');
    await post(agent, '/api/auth/register', {
      name: 'Resend',
      email,
      password: 'AbarHost!2345',
    }).expect(201);

    const resend = await post(agent, '/api/auth/resend-verification', {}).expect(202);
    expect(resend.body.alreadyVerified).toBe(false);
    expect(typeof resend.body.devVerificationToken).toBe('string');
    const active = await prisma.emailVerificationToken.findMany({
      where: { user: { email }, usedAt: null },
    });
    expect(active).toHaveLength(1);

    await post(agent, '/api/auth/verify-email', {
      token: 'x'.repeat(40),
    }).expect(400);
    await post(agent, '/api/auth/verify-email', {
      token: resend.body.devVerificationToken,
    }).expect(200);
  });
});
