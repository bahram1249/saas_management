import { INestApplication } from '@nestjs/common';
import type { Agent } from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { agentFor, createTestApp, registerUser, uniqueEmail } from './test-app';

describe('HTTP security boundaries', () => {
  let app: INestApplication;
  let agent: Agent;
  let unauthenticated: Agent;

  beforeAll(async () => {
    const ctx = await createTestApp();
    app = ctx.app;
    agent = agentFor(ctx);
    unauthenticated = agentFor(ctx);
  });

  afterAll(async () => {
    await app.close();
  });

  it('sets baseline security headers and hides the server technology', async () => {
    const response = await agent.get('/api/health').expect(200);
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['x-frame-options']).toBeDefined();
    expect(response.headers['referrer-policy']).toBeDefined();
    expect(response.headers['x-powered-by']).toBeUndefined();
  });

  it('does not grant CORS to an untrusted origin', async () => {
    const response = await agent
      .options('/api/health')
      .set('Origin', 'https://evil.example.test')
      .set('Access-Control-Request-Method', 'GET');
    expect(response.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('requires a session for workspace data and a signature for agent operations', async () => {
    const registered = await registerUser(agent, { email: uniqueEmail('security-owner') });
    await unauthenticated.get(`/api/workspaces/${registered.workspaceId}/volumes`).expect(401);
    await unauthenticated.get('/api/agent/operations/next').expect(401);
    await unauthenticated.get('/api/workspaces').expect(401);
  });

  it('rejects cookie-authenticated mutations without a trusted origin', async () => {
    const email = uniqueEmail('security-csrf');
    await registerUser(agent, { email });
    const response = await agent.post('/api/workspaces').send({ name: 'CSRF' }).expect(403);
    expect(response.body.error.code).toBe('CSRF_ORIGIN_REJECTED');
  });

  it('does not expose session material in the login body', async () => {
    const email = uniqueEmail('security-cookie');
    await registerUser(agent, { email });
    const login = await agent
      .post('/api/auth/login')
      .set('Origin', 'http://localhost:3000')
      .send({ email, password: 'AbarHost!2345' })
      .expect(200);
    expect(JSON.stringify(login.body)).not.toContain('abarhost_session');
    expect(JSON.stringify(login.body)).not.toContain('passwordHash');
    const cookie = String(login.headers['set-cookie']);
    expect(cookie).toContain('HttpOnly');
    expect(cookie.toLowerCase()).toContain('samesite=lax');
  });
});
