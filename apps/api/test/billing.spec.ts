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
  uniqueEmail,
} from './test-app';

describe('Wallet top-up payment simulator', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let owner: Agent;
  let other: Agent;
  let workspaceId: string;

  beforeAll(async () => {
    const ctx = await createTestApp();
    app = ctx.app;
    prisma = ctx.prisma;
    owner = agentFor(ctx);
    other = agentFor(ctx);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
    const registered = await registerUser(owner, { email: uniqueEmail('billing-owner') });
    workspaceId = registered.workspaceId;
  });

  function topUp(body: Record<string, unknown>) {
    return post(owner, `/api/workspaces/${workspaceId}/billing/topups`, body);
  }

  it('credits the wallet once for a signed success callback', async () => {
    const initial = await owner.get(`/api/workspaces/${workspaceId}/billing`).expect(200);
    expect(initial.body.balanceIrr).toBe('0');

    const topup = await topUp({
      amountIrr: 500_000,
      idempotencyKey: 'topup-success-1',
    }).expect(201);
    expect(topup.body.status).toBe('PENDING');
    expect(topup.body.amountIrr).toBe('500000');
    expect(topup.body.simulator).toBeTruthy();

    const duplicate = await topUp({
      amountIrr: 500_000,
      idempotencyKey: 'topup-success-1',
    }).expect(201);
    expect(duplicate.body.id).toBe(topup.body.id);
    expect(await prisma.payment.count({ where: { workspaceId } })).toBe(1);

    const invalid = await post(owner, '/api/payments/simulator/callback', {
      ref: topup.body.simulator.ref,
      status: 'SUCCESS',
      exp: topup.body.simulator.exp,
      signature: 'x'.repeat(43),
    }).expect(401);
    expect(invalid.body.error.code).toBe('PAYMENT_CALLBACK_INVALID');

    // Gateway callbacks arrive server-to-server without an Origin header.
    const settled = await owner
      .post('/api/payments/simulator/callback')
      .send({
        ref: topup.body.simulator.ref,
        status: 'SUCCESS',
        exp: topup.body.simulator.exp,
        signature: topup.body.simulator.success.signature,
      })
      .expect(200);
    expect(settled.body.payment.status).toBe('SUCCEEDED');
    expect(settled.body.balanceIrr).toBe('500000');

    const replay = await post(owner, '/api/payments/simulator/callback', {
      ref: topup.body.simulator.ref,
      status: 'SUCCESS',
      exp: topup.body.simulator.exp,
      signature: topup.body.simulator.success.signature,
    }).expect(200);
    expect(replay.body.balanceIrr).toBe('500000');
    expect(await prisma.walletTransaction.count({ where: { wallet: { workspaceId } } })).toBe(1);

    const summary = await owner.get(`/api/workspaces/${workspaceId}/billing`).expect(200);
    expect(summary.body.balanceIrr).toBe('500000');
    expect(summary.body.payments).toHaveLength(1);
  });

  it('records a failed callback without crediting the wallet', async () => {
    const topup = await topUp({ amountIrr: 250_000 }).expect(201);
    const failed = await post(owner, '/api/payments/simulator/callback', {
      ref: topup.body.simulator.ref,
      status: 'FAILED',
      exp: topup.body.simulator.exp,
      signature: topup.body.simulator.failure.signature,
    }).expect(200);
    expect(failed.body.payment.status).toBe('FAILED');
    expect(failed.body.balanceIrr).toBe('0');

    const summary = await owner.get(`/api/workspaces/${workspaceId}/billing`).expect(200);
    expect(summary.body.balanceIrr).toBe('0');
    expect(summary.body.payments[0].status).toBe('FAILED');
  });

  it('rejects expired callbacks, unknown refs and cross-tenant billing access', async () => {
    const topup = await topUp({ amountIrr: 100_000 }).expect(201);
    const expired = await post(owner, '/api/payments/simulator/callback', {
      ref: topup.body.simulator.ref,
      status: 'SUCCESS',
      exp: Date.now() - 1000,
      signature: topup.body.simulator.success.signature,
    }).expect(400);
    expect(expired.body.error.code).toBe('PAYMENT_CALLBACK_INVALID');

    const unknown = await post(owner, '/api/payments/simulator/callback', {
      ref: 'sim_unknown_reference',
      status: 'SUCCESS',
      exp: Date.now() + 60_000,
      signature: topup.body.simulator.success.signature,
    }).expect(401);
    expect(unknown.body.error.code).toBe('PAYMENT_CALLBACK_INVALID');

    await other.get(`/api/workspaces/${workspaceId}/billing`).expect(401);
    await other
      .post(`/api/workspaces/${workspaceId}/billing/topups`)
      .set('Origin', 'http://localhost:3000')
      .send({ amountIrr: 100_000 })
      .expect(401);
  });
});
