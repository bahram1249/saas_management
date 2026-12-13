import { INestApplication } from '@nestjs/common';
import type { Agent } from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PrismaService } from '../src/prisma/prisma.module';
import { BillingService } from '../src/billing/billing.service';
import { EntitlementsService } from '../src/billing/entitlements.service';
import {
  agentFor,
  createTestApp,
  patch,
  post,
  registerUser,
  resetDatabase,
  uniqueEmail,
} from './test-app';

describe('Billing lifecycle and entitlements', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let owner: Agent;
  let admin: Agent;
  let workspaceId: string;
  let basicPlanId: string;
  let proPlanId: string;
  let freePlanId: string;

  beforeAll(async () => {
    const ctx = await createTestApp();
    app = ctx.app;
    prisma = ctx.prisma;
    owner = agentFor(ctx);
    admin = agentFor(ctx);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
    const adminAccount = await registerUser(admin, { email: uniqueEmail('bill-admin') });
    await prisma.user.update({
      where: { id: adminAccount.userId },
      data: { isPlatformAdmin: true },
    });
    const registered = await registerUser(owner, { email: uniqueEmail('bill-owner') });
    workspaceId = registered.workspaceId;
    const plan = async (key: string, price: number, limits: Record<string, number>) => {
      const created = await post(admin, '/api/admin/plans', {
        key,
        name: key,
        monthlyPriceIrr: price,
        annualPriceIrr: price * 10,
        cpuMillicores: 2000,
        memoryMb: 2048,
        storageMb: 10240,
        backupMb: 1024,
        projectsLimit: 2,
        servicesLimit: 5,
        domainsLimit: 5,
        membersLimit: 5,
        ...limits,
      }).expect(201);
      return created.body.id as string;
    };
    basicPlanId = await plan('basic', 1_000_000, {});
    proPlanId = await plan('pro', 2_000_000, { projectsLimit: 10, servicesLimit: 20 });
    freePlanId = await plan('free-limited', 0, { projectsLimit: 0 });
    await prisma.wallet.upsert({
      where: { workspaceId },
      create: { workspaceId, balanceIrr: 10_000_000n },
      update: { balanceIrr: 10_000_000n },
    });
  });

  it('subscribes, pays from the wallet and enforces entitlements', async () => {
    const subscribed = await post(owner, `/api/workspaces/${workspaceId}/billing/subscribe`, {
      planId: basicPlanId,
      interval: 'MONTHLY',
    }).expect(201);
    expect(subscribed.body.paid).toBe(true);
    expect(subscribed.body.subscription.status).toBe('ACTIVE');
    const wallet = await prisma.wallet.findUniqueOrThrow({ where: { workspaceId } });
    expect(wallet.balanceIrr).toBe(9_000_000n);

    await prisma.plan.update({
      where: { id: basicPlanId },
      data: { projectsLimit: 0 },
    });
    const denied = await post(owner, `/api/workspaces/${workspaceId}/projects`, {
      name: 'Blocked project',
    }).expect(402);
    expect(denied.body.error.code).toBe('LIMIT_REACHED');

    await prisma.subscription.update({
      where: { workspaceId },
      data: { status: 'SUSPENDED' },
    });
    const suspended = await post(owner, `/api/workspaces/${workspaceId}/projects`, {
      name: 'Suspended project',
    }).expect(402);
    expect(suspended.body.error.code).toBe('SUBSCRIPTION_SUSPENDED');
  });

  it('renews from the wallet and moves through grace to suspension', async () => {
    await post(owner, `/api/workspaces/${workspaceId}/billing/subscribe`, {
      planId: basicPlanId,
      interval: 'MONTHLY',
    }).expect(201);
    const billing = app.get(BillingService);
    await prisma.subscription.update({
      where: { workspaceId },
      data: { currentPeriodEnd: new Date(Date.now() - 1000) },
    });
    const renewed = await billing.runRenewals();
    expect(renewed.renewed).toBe(1);
    const afterRenewal = await prisma.subscription.findUniqueOrThrow({ where: { workspaceId } });
    expect(afterRenewal.status).toBe('ACTIVE');

    await prisma.wallet.update({ where: { workspaceId }, data: { balanceIrr: 0n } });
    await prisma.subscription.update({
      where: { workspaceId },
      data: {
        currentPeriodEnd: new Date(Date.now() - 1000),
        status: 'ACTIVE',
        graceEndsAt: null,
      },
    });
    const grace = await billing.runRenewals();
    expect(grace.processed).toBe(1);
    const afterGrace = await prisma.subscription.findUniqueOrThrow({ where: { workspaceId } });
    expect(afterGrace.status).toBe('GRACE');

    await prisma.subscription.update({
      where: { workspaceId },
      data: { graceEndsAt: new Date(Date.now() - 1000) },
    });
    const suspended = await billing.runRenewals();
    expect(suspended.suspended).toBe(1);
    const afterSuspend = await prisma.subscription.findUniqueOrThrow({ where: { workspaceId } });
    expect(afterSuspend.status).toBe('SUSPENDED');
  });

  it('pays invoices idempotently, records manual payments and refunds', async () => {
    await post(owner, `/api/workspaces/${workspaceId}/billing/subscribe`, {
      planId: basicPlanId,
      interval: 'MONTHLY',
    }).expect(201);
    await prisma.wallet.update({ where: { workspaceId }, data: { balanceIrr: 5_000_000n } });
    const invoice = await prisma.invoice.create({
      data: {
        workspaceId,
        number: `TEST-${Date.now()}`,
        status: 'OPEN',
        subtotalIrr: 100_000n,
        totalIrr: 100_000n,
        dueAt: new Date(Date.now() + 86_400_000),
      },
    });
    const paid = await post(
      owner,
      `/api/workspaces/${workspaceId}/billing/invoices/${invoice.id}/pay`,
      {},
    );
    expect(paid.status).toBe(201);
    const before = await prisma.wallet.findUniqueOrThrow({ where: { workspaceId } });
    const duplicate = await post(
      owner,
      `/api/workspaces/${workspaceId}/billing/invoices/${invoice.id}/pay`,
      {},
    ).expect(201);
    expect(duplicate.body.alreadyPaid).toBe(true);
    const after = await prisma.wallet.findUniqueOrThrow({ where: { workspaceId } });
    expect(after.balanceIrr).toBe(before.balanceIrr);

    const manual = await post(
      admin,
      `/api/admin/billing/workspaces/${workspaceId}/manual-payments`,
      { amountIrr: 500_000, reference: 'bank-001' },
    ).expect(201);
    expect(manual.body.method).toBe('MANUAL');
    const refunded = await post(admin, `/api/admin/billing/payments/${manual.body.id}/refund`, {
      amountIrr: 200_000,
    }).expect(201);
    expect(refunded.body.refundedIrr).toBe('200000');
  });

  it('changes plans with prorata accounting and supports plan CRUD', async () => {
    await post(owner, `/api/workspaces/${workspaceId}/billing/subscribe`, {
      planId: basicPlanId,
      interval: 'MONTHLY',
    }).expect(201);
    const before = await prisma.wallet.findUniqueOrThrow({ where: { workspaceId } });
    const changed = await post(owner, `/api/workspaces/${workspaceId}/billing/change-plan`, {
      planId: proPlanId,
      interval: 'MONTHLY',
    }).expect(201);
    const after = await prisma.wallet.findUniqueOrThrow({ where: { workspaceId } });
    expect(BigInt(changed.body.deltaIrr)).toBeGreaterThan(0n);
    expect(after.balanceIrr).toBeLessThan(before.balanceIrr);
    const subscription = await prisma.subscription.findUniqueOrThrow({ where: { workspaceId } });
    expect(subscription.planId).toBe(proPlanId);
    expect(subscription.priceIrr).toBe(2_000_000n);

    const plans = await admin.get('/api/admin/plans').expect(200);
    expect(plans.body.items.length).toBeGreaterThanOrEqual(3);
    await patch(admin, `/api/admin/plans/${freePlanId}`, { isActive: false }).expect(200);
    const disabled = await prisma.plan.findUniqueOrThrow({ where: { id: freePlanId } });
    expect(disabled.isActive).toBe(false);
  });

  it('exposes entitlement helpers for storage and domains', async () => {
    await post(owner, `/api/workspaces/${workspaceId}/billing/subscribe`, {
      planId: basicPlanId,
      interval: 'MONTHLY',
    }).expect(201);
    await prisma.plan.update({
      where: { id: basicPlanId },
      data: { storageMb: 10, domainsLimit: 0 },
    });
    const entitlements = app.get(EntitlementsService);
    await expect(entitlements.assertStorage(workspaceId, 64)).rejects.toThrow();
    await expect(entitlements.assertStorage(workspaceId, 1)).resolves.toBeUndefined();
    await expect(entitlements.assertDomainCreate(workspaceId)).rejects.toThrow();
  });
});
