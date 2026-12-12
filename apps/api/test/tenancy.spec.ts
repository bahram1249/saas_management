import { INestApplication } from '@nestjs/common';
import type { Agent } from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PrismaService } from '../src/prisma/prisma.module';
import {
  agentFor,
  createTestApp,
  patch,
  post,
  registerUser,
  resetDatabase,
  uniqueEmail,
} from './test-app';

describe('Tenant isolation and roles', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let alice: Agent;
  let bob: Agent;

  beforeAll(async () => {
    const ctx = await createTestApp();
    app = ctx.app;
    prisma = ctx.prisma;
    alice = agentFor(ctx);
    bob = agentFor(ctx);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
  });

  it('denies cross-tenant access and enforces workspace roles', async () => {
    const aliceEmail = uniqueEmail('alice');
    const bobEmail = uniqueEmail('bob');
    const aliceUser = await registerUser(alice, { email: aliceEmail, name: 'Alice' });
    const bobUser = await registerUser(bob, { email: bobEmail, name: 'Bob' });

    const workspace = await alice
      .post('/api/workspaces')
      .set('Origin', 'http://localhost:3000')
      .send({ name: 'Acme' })
      .expect(201);
    const workspaceId = workspace.body.id as string;

    const project = await alice
      .post(`/api/workspaces/${workspaceId}/projects`)
      .set('Origin', 'http://localhost:3000')
      .send({ name: 'Shop', description: 'Acme shop' })
      .expect(201);
    expect(project.body.environments).toHaveLength(1);

    // Bob cannot see or write to Alice's workspace even with a valid session.
    const denied = await bob.get(`/api/workspaces/${workspaceId}`).expect(404);
    expect(denied.body.error.code).toBe('WORKSPACE_NOT_FOUND');
    await bob
      .post(`/api/workspaces/${workspaceId}/projects`)
      .set('Origin', 'http://localhost:3000')
      .send({ name: 'Intrusion' })
      .expect(404);

    // Invite Bob as viewer and accept.
    const invite = await alice
      .post(`/api/workspaces/${workspaceId}/invitations`)
      .set('Origin', 'http://localhost:3000')
      .send({ email: bobEmail, role: 'VIEWER' })
      .expect(201);
    expect(invite.body.role).toBe('VIEWER');
    const token = invite.body.acceptToken as string;
    expect(token.length).toBeGreaterThan(10);

    const preview = await bob.get(`/api/invitations/${token}`).expect(200);
    expect(preview.body.workspaceName).toBe('Acme');
    expect(preview.body.email).toBe(bobEmail);

    await bob
      .post(`/api/invitations/${token}/accept`)
      .set('Origin', 'http://localhost:3000')
      .expect(201);

    const visible = await bob.get(`/api/workspaces/${workspaceId}`).expect(200);
    expect(visible.body.role).toBe('VIEWER');

    const viewerDenied = await bob
      .post(`/api/workspaces/${workspaceId}/projects`)
      .set('Origin', 'http://localhost:3000')
      .send({ name: 'Viewer project' })
      .expect(403);
    expect(viewerDenied.body.error.code).toBe('WORKSPACE_ROLE_REQUIRED');

    // Promote to developer; creation becomes allowed.
    await alice
      .patch(`/api/workspaces/${workspaceId}/members/${bobUser.userId}`)
      .set('Origin', 'http://localhost:3000')
      .send({ role: 'DEVELOPER' })
      .expect(200);
    await bob
      .post(`/api/workspaces/${workspaceId}/projects`)
      .set('Origin', 'http://localhost:3000')
      .send({ name: 'Bob project' })
      .expect(201);

    // Last owner safeguard.
    const demote = await alice
      .patch(`/api/workspaces/${workspaceId}/members/${aliceUser.userId}`)
      .set('Origin', 'http://localhost:3000')
      .send({ role: 'ADMIN' })
      .expect(409);
    expect(demote.body.error.code).toBe('LAST_OWNER_REQUIRED');

    // Cross-tenant: Bob's own workspace is invisible to Alice.
    const bobWorkspace = await bob
      .post('/api/workspaces')
      .set('Origin', 'http://localhost:3000')
      .send({ name: 'Bob workspace' })
      .expect(201);
    await alice.get(`/api/workspaces/${bobWorkspace.body.id}`).expect(404);
    await alice.get(`/api/workspaces/${bobWorkspace.body.id}/projects`).expect(404);

    // Audit events are tenant scoped.
    const audit = await alice.get(`/api/workspaces/${workspaceId}/audit`).expect(200);
    expect(
      audit.body.items.some((item: { action: string }) => item.action === 'project.created'),
    ).toBe(true);
    const bobAudit = await alice.get(`/api/workspaces/${bobWorkspace.body.id}/audit`).expect(404);
    expect(bobAudit.body.error.code).toBe('WORKSPACE_NOT_FOUND');

    expect(bobUser.userId).not.toBe(aliceUser.userId);
  });

  it('scopes API tokens to their workspace and enforces write scope', async () => {
    const email = uniqueEmail('token-owner');
    await registerUser(alice, { email });
    const workspace = await alice
      .post('/api/workspaces')
      .set('Origin', 'http://localhost:3000')
      .send({ name: 'Token workspace' })
      .expect(201);
    const workspaceId = workspace.body.id as string;

    const readToken = await alice
      .post(`/api/workspaces/${workspaceId}/tokens`)
      .set('Origin', 'http://localhost:3000')
      .send({ name: 'read-only', expiresInDays: 30, scopes: ['read'] })
      .expect(201);
    const rawRead = readToken.body.token as string;
    expect(rawRead.startsWith('abh_')).toBe(true);

    const list = await alice
      .get(`/api/workspaces/${workspaceId}/tokens`)
      .set('Authorization', `Bearer ${rawRead}`)
      .expect(200);
    expect(list.body.items).toHaveLength(1);
    expect(list.body.items[0].tokenHash).toBeUndefined();

    const deniedWrite = await alice
      .post(`/api/workspaces/${workspaceId}/projects`)
      .set('Authorization', `Bearer ${rawRead}`)
      .send({ name: 'Denied' })
      .expect(403);
    expect(deniedWrite.body.error.code).toBe('TOKEN_SCOPE_DENIED');

    const writeToken = await alice
      .post(`/api/workspaces/${workspaceId}/tokens`)
      .set('Origin', 'http://localhost:3000')
      .send({ name: 'deploy', expiresInDays: 30, scopes: ['read', 'write'] })
      .expect(201);
    const rawWrite = writeToken.body.token as string;

    await alice
      .post(`/api/workspaces/${workspaceId}/projects`)
      .set('Authorization', `Bearer ${rawWrite}`)
      .send({ name: 'Token project' })
      .expect(201);

    // Token cannot access another workspace.
    const other = await alice
      .post('/api/workspaces')
      .set('Origin', 'http://localhost:3000')
      .send({ name: 'Other workspace' })
      .expect(201);
    await alice
      .get(`/api/workspaces/${other.body.id}`)
      .set('Authorization', `Bearer ${rawWrite}`)
      .expect(404);

    // Revocation takes effect immediately.
    const tokenId = writeToken.body.id as string;
    await alice
      .delete(`/api/workspaces/${workspaceId}/tokens/${tokenId}`)
      .set('Origin', 'http://localhost:3000')
      .expect(200);
    await alice
      .get(`/api/workspaces/${workspaceId}/projects`)
      .set('Authorization', `Bearer ${rawWrite}`)
      .expect(401);
  });

  it('prevents removing or demoting the last owner', async () => {
    const email = uniqueEmail('owner-guard');
    const owner = await registerUser(alice, { email });
    const colleague = await registerUser(bob, { email: uniqueEmail('colleague') });

    const invite = await alice
      .post(`/api/workspaces/${owner.workspaceId}/invitations`)
      .set('Origin', 'http://localhost:3000')
      .send({ email: (await bob.get('/api/auth/me').expect(200)).body.user.email, role: 'ADMIN' })
      .expect(201);
    await bob
      .post(`/api/invitations/${invite.body.acceptToken}/accept`)
      .set('Origin', 'http://localhost:3000')
      .expect(201);

    await alice
      .patch(`/api/workspaces/${owner.workspaceId}/members/${owner.userId}`)
      .set('Origin', 'http://localhost:3000')
      .send({ role: 'VIEWER' })
      .expect(409);

    // Admin cannot remove the owner.
    const removeOwner = await bob
      .delete(`/api/workspaces/${owner.workspaceId}/members/${owner.userId}`)
      .set('Origin', 'http://localhost:3000')
      .expect(403);
    expect(removeOwner.body.error.code).toBe('WORKSPACE_ROLE_REQUIRED');

    // A promoted second owner makes demotion possible.
    await alice
      .patch(`/api/workspaces/${owner.workspaceId}/members/${colleague.userId}`)
      .set('Origin', 'http://localhost:3000')
      .send({ role: 'OWNER' })
      .expect(200);
    await alice
      .patch(`/api/workspaces/${owner.workspaceId}/members/${owner.userId}`)
      .set('Origin', 'http://localhost:3000')
      .send({ role: 'ADMIN' })
      .expect(200);
  });
});
