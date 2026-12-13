import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { Prisma, type SubscriptionStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.module';
import { AuditService } from '../audit/audit.service';
import { AppException, ErrorCodes } from '../common/app-exception';
import { randomToken } from '../common/security';
import { NotificationsService } from '../notifications/notifications.service';
import type { SimulatorCallbackDto, TopUpDto } from './billing.dto';

interface Actor {
  userId: string;
  workspaceId: string;
}

const paymentSelect = {
  id: true,
  amountIrr: true,
  status: true,
  method: true,
  gatewayRef: true,
  paidAt: true,
  createdAt: true,
} satisfies Prisma.PaymentSelect;

@Injectable()
export class BillingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly config: ConfigService,
    private readonly notifications: NotificationsService,
  ) {}

  private get simulatorEnabled(): boolean {
    return this.config.get<boolean>('PAYMENT_SIMULATOR_ENABLED') === true;
  }

  private get simulatorSecret(): string {
    const secret = this.config.get<string>('PAYMENT_SIMULATOR_SECRET');
    if (!secret) {
      throw new Error('PAYMENT_SIMULATOR_SECRET is required when the payment simulator is enabled');
    }
    return secret;
  }

  private async wallet(workspaceId: string) {
    return this.prisma.wallet.upsert({
      where: { workspaceId },
      create: { workspaceId },
      update: {},
      select: { balanceIrr: true },
    });
  }

  async summary(workspaceId: string) {
    const [wallet, payments, plans, subscription, invoices] = await Promise.all([
      this.wallet(workspaceId),
      this.prisma.payment.findMany({
        where: { workspaceId },
        orderBy: { createdAt: 'desc' },
        take: 20,
        select: paymentSelect,
      }),
      this.plans(),
      this.subscription(workspaceId),
      this.invoices(workspaceId),
    ]);
    return {
      balanceIrr: wallet.balanceIrr.toString(),
      payments: payments.map((payment) => this.presentPayment(payment)),
      plans: plans.items,
      subscription,
      invoices: invoices.items,
    };
  }

  async topUp(actor: Actor, dto: TopUpDto) {
    if (!this.simulatorEnabled) {
      throw new AppException(
        ErrorCodes.PAYMENT_SIMULATOR_DISABLED,
        'No payment gateway is configured',
        409,
      );
    }
    const idempotencyKey = dto.idempotencyKey
      ? `topup:${actor.workspaceId}:${dto.idempotencyKey}`
      : `topup:${actor.workspaceId}:${randomToken(18)}`;

    const existing = await this.prisma.payment.findUnique({
      where: { idempotencyKey },
      select: paymentSelect,
    });
    if (existing) return this.presentPayment(existing);

    const payment = await this.prisma.payment.create({
      data: {
        workspaceId: actor.workspaceId,
        amountIrr: BigInt(dto.amountIrr),
        status: 'PENDING',
        method: 'GATEWAY',
        gatewayRef: `sim_${randomToken(16)}`,
        idempotencyKey,
      },
      select: paymentSelect,
    });
    await this.audit.record({
      workspaceId: actor.workspaceId,
      actorUserId: actor.userId,
      action: 'billing.topup_initiated',
      targetType: 'payment',
      targetId: payment.id,
      metadata: { amountIrr: dto.amountIrr, method: 'GATEWAY' },
    });
    return this.presentPayment(payment);
  }

  async simulatorCallback(dto: SimulatorCallbackDto) {
    if (!this.simulatorEnabled) {
      throw new AppException(
        ErrorCodes.PAYMENT_SIMULATOR_DISABLED,
        'No payment gateway is configured',
        404,
      );
    }
    if (dto.exp < Date.now()) {
      throw new AppException(
        ErrorCodes.PAYMENT_CALLBACK_INVALID,
        'Simulator callback expired',
        400,
      );
    }
    if (!this.signatureMatches(dto)) {
      throw new AppException(
        ErrorCodes.PAYMENT_CALLBACK_INVALID,
        'Invalid simulator signature',
        401,
      );
    }

    const payment = await this.prisma.payment.findUnique({
      where: { gatewayRef: dto.ref },
      select: { ...paymentSelect, workspaceId: true },
    });
    if (!payment) throw new AppException(ErrorCodes.PAYMENT_NOT_FOUND, 'Payment not found', 404);
    if (payment.status === 'SUCCEEDED') {
      return this.settledView(payment.workspaceId, payment.id);
    }
    if (payment.status !== 'PENDING') {
      throw new AppException(ErrorCodes.PAYMENT_CALLBACK_INVALID, 'Payment is not pending', 409);
    }

    if (dto.status === 'FAILED') {
      await this.prisma.payment.updateMany({
        where: { id: payment.id, status: 'PENDING' },
        data: { status: 'FAILED' },
      });
      await this.audit.record({
        workspaceId: payment.workspaceId,
        action: 'billing.topup_failed',
        targetType: 'payment',
        targetId: payment.id,
      });
      return this.settledView(payment.workspaceId, payment.id);
    }

    try {
      const credited = await this.prisma.$transaction(async (tx) => {
        const claimed = await tx.payment.updateMany({
          where: { id: payment.id, status: 'PENDING' },
          data: { status: 'SUCCEEDED', paidAt: new Date() },
        });
        if (claimed.count !== 1) return false;

        const wallet = await tx.wallet.upsert({
          where: { workspaceId: payment.workspaceId },
          create: { workspaceId: payment.workspaceId, balanceIrr: payment.amountIrr },
          update: { balanceIrr: { increment: payment.amountIrr } },
          select: { id: true, balanceIrr: true },
        });
        await tx.walletTransaction.create({
          data: {
            walletId: wallet.id,
            amountIrr: payment.amountIrr,
            balanceAfterIrr: wallet.balanceIrr,
            type: 'TOPUP',
            description: 'Payment simulator top-up',
            idempotencyKey: `payment:${payment.id}`,
          },
        });
        return true;
      });
      if (!credited) return this.settledView(payment.workspaceId, payment.id);
      await this.audit.record({
        workspaceId: payment.workspaceId,
        action: 'billing.topup_succeeded',
        targetType: 'payment',
        targetId: payment.id,
        metadata: { amountIrr: payment.amountIrr.toString() },
      });
    } catch (error) {
      // A concurrent callback won the unique wallet-transaction key. Treat it
      // as idempotent and return the settled payment.
      if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002')) {
        throw error;
      }
    }
    return this.settledView(payment.workspaceId, payment.id);
  }

  private async settledView(workspaceId: string, paymentId: string) {
    const [payment, wallet] = await Promise.all([
      this.prisma.payment.findUniqueOrThrow({
        where: { id: paymentId },
        select: paymentSelect,
      }),
      this.wallet(workspaceId),
    ]);
    return {
      ok: true,
      payment: this.presentPayment(payment),
      balanceIrr: wallet.balanceIrr.toString(),
    };
  }

  private presentPayment(payment: {
    id: string;
    amountIrr: bigint;
    status: string;
    method: string;
    gatewayRef: string | null;
    paidAt: Date | null;
    createdAt: Date;
  }) {
    const base = {
      id: payment.id,
      amountIrr: payment.amountIrr.toString(),
      status: payment.status,
      method: payment.method,
      paidAt: payment.paidAt,
      createdAt: payment.createdAt,
    };
    if (!this.simulatorEnabled || !payment.gatewayRef || payment.status !== 'PENDING') {
      return { ...base, simulator: null };
    }

    const exp = Date.now() + 15 * 60 * 1000;
    const sign = (status: 'SUCCESS' | 'FAILED') =>
      createHmac('sha256', this.simulatorSecret)
        .update(`${payment.gatewayRef}:${status}:${exp}`)
        .digest('base64url');

    return {
      ...base,
      simulator: {
        ref: payment.gatewayRef,
        exp,
        success: { status: 'SUCCESS' as const, signature: sign('SUCCESS') },
        failure: { status: 'FAILED' as const, signature: sign('FAILED') },
      },
    };
  }

  private signatureMatches(dto: SimulatorCallbackDto): boolean {
    const expected = createHmac('sha256', this.simulatorSecret)
      .update(`${dto.ref}:${dto.status}:${dto.exp}`)
      .digest();
    const provided = Buffer.from(dto.signature, 'base64url');
    return provided.length === expected.length && timingSafeEqual(provided, expected);
  }

  private taxPercent(): number {
    const value = Number(this.config.get<string>('BILLING_TAX_PERCENT') ?? 0);
    return Number.isFinite(value) && value >= 0 ? value : 0;
  }

  async plans() {
    const items = await this.prisma.plan.findMany({
      where: { isActive: true },
      orderBy: { monthlyPriceIrr: 'asc' },
    });
    return {
      items: items.map((plan) => ({
        ...plan,
        monthlyPriceIrr: plan.monthlyPriceIrr.toString(),
        annualPriceIrr: plan.annualPriceIrr.toString(),
      })),
    };
  }

  async subscription(workspaceId: string) {
    const subscription = await this.prisma.subscription.findUnique({
      where: { workspaceId },
      include: { plan: true },
    });
    if (!subscription) return null;
    return {
      ...subscription,
      priceIrr: subscription.priceIrr.toString(),
      plan: {
        ...subscription.plan,
        monthlyPriceIrr: subscription.plan.monthlyPriceIrr.toString(),
        annualPriceIrr: subscription.plan.annualPriceIrr.toString(),
      },
    };
  }

  private async createInvoice(
    tx: Prisma.TransactionClient,
    input: {
      workspaceId: string;
      subscriptionId?: string;
      description: string;
      subtotalIrr: bigint;
      discountIrr?: bigint;
      periodStart?: Date;
      periodEnd?: Date;
    },
  ) {
    const discount = input.discountIrr ?? 0n;
    const tax = (input.subtotalIrr * BigInt(this.taxPercent())) / 100n;
    const total = input.subtotalIrr - discount + tax;
    return tx.invoice.create({
      data: {
        workspaceId: input.workspaceId,
        subscriptionId: input.subscriptionId ?? null,
        number: `INV-${Date.now().toString(36).toUpperCase()}-${randomToken(3).toUpperCase()}`,
        status: 'OPEN',
        subtotalIrr: input.subtotalIrr,
        discountIrr: discount,
        taxIrr: tax,
        totalIrr: total,
        periodStart: input.periodStart ?? null,
        periodEnd: input.periodEnd ?? null,
        dueAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        items: {
          create: {
            description: input.description,
            quantity: 1,
            unitPriceIrr: input.subtotalIrr,
            amountIrr: input.subtotalIrr,
          },
        },
      },
      include: { items: true },
    });
  }

  private async debitWallet(
    tx: Prisma.TransactionClient,
    workspaceId: string,
    amount: bigint,
    type: string,
    description: string,
    idempotencyKey: string,
  ) {
    const wallet = await tx.wallet.upsert({
      where: { workspaceId },
      create: { workspaceId },
      update: {},
      select: { id: true },
    });
    const claimed = await tx.wallet.updateMany({
      where: { workspaceId, balanceIrr: { gte: amount } },
      data: { balanceIrr: { decrement: amount } },
    });
    if (claimed.count !== 1) {
      throw new AppException(ErrorCodes.INSUFFICIENT_BALANCE, 'Insufficient wallet balance', 402);
    }
    const updated = await tx.wallet.findUniqueOrThrow({
      where: { workspaceId },
      select: { balanceIrr: true },
    });
    await tx.walletTransaction.create({
      data: {
        walletId: wallet.id,
        amountIrr: -amount,
        balanceAfterIrr: updated.balanceIrr,
        type,
        description,
        idempotencyKey,
      },
    });
    return updated.balanceIrr;
  }

  private async creditWallet(
    tx: Prisma.TransactionClient,
    workspaceId: string,
    amount: bigint,
    type: string,
    description: string,
    idempotencyKey: string,
  ) {
    const wallet = await tx.wallet.upsert({
      where: { workspaceId },
      create: { workspaceId, balanceIrr: amount },
      update: { balanceIrr: { increment: amount } },
      select: { id: true, balanceIrr: true },
    });
    await tx.walletTransaction.create({
      data: {
        walletId: wallet.id,
        amountIrr: amount,
        balanceAfterIrr: wallet.balanceIrr,
        type,
        description,
        idempotencyKey,
      },
    });
    return wallet.balanceIrr;
  }

  async subscribe(
    actor: Actor,
    input: { planId: string; interval: 'MONTHLY' | 'ANNUAL' },
  ): Promise<Record<string, unknown>> {
    const plan = await this.prisma.plan.findFirst({
      where: { id: input.planId, isActive: true },
    });
    if (!plan) throw new AppException(ErrorCodes.PLAN_NOT_FOUND, 'Plan not found', 404);
    const existing = await this.prisma.subscription.findUnique({
      where: { workspaceId: actor.workspaceId },
      select: { id: true, status: true },
    });
    if (existing && existing.status !== 'CANCELLED' && existing.status !== 'EXPIRED') {
      return this.changePlan(actor, input);
    }
    const months = input.interval === 'ANNUAL' ? 12 : 1;
    const price = input.interval === 'ANNUAL' ? plan.annualPriceIrr : plan.monthlyPriceIrr;
    const start = new Date();
    const end = new Date(start);
    end.setMonth(end.getMonth() + months);
    const result = await this.prisma.$transaction(async (tx) => {
      const subscription = await tx.subscription.upsert({
        where: { workspaceId: actor.workspaceId },
        create: {
          workspaceId: actor.workspaceId,
          planId: plan.id,
          status: 'GRACE',
          currentPeriodStart: start,
          currentPeriodEnd: end,
          priceIrr: price,
          graceEndsAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        },
        update: {
          planId: plan.id,
          status: 'GRACE',
          currentPeriodStart: start,
          currentPeriodEnd: end,
          priceIrr: price,
          cancelAtPeriodEnd: false,
          graceEndsAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        },
      });
      const invoice = await this.createInvoice(tx, {
        workspaceId: actor.workspaceId,
        subscriptionId: subscription.id,
        description: `${plan.name} (${input.interval.toLowerCase()})`,
        subtotalIrr: price,
        periodStart: start,
        periodEnd: end,
      });
      let paid = false;
      try {
        await this.debitWallet(
          tx,
          actor.workspaceId,
          invoice.totalIrr,
          'SUBSCRIPTION',
          `Subscription ${plan.key}`,
          `invoice:${invoice.id}`,
        );
        await tx.invoice.update({
          where: { id: invoice.id },
          data: { status: 'PAID', paidAt: new Date() },
        });
        await tx.subscription.update({
          where: { id: subscription.id },
          data: { status: 'ACTIVE', graceEndsAt: null },
        });
        paid = true;
      } catch (error) {
        if (!(error instanceof AppException)) throw error;
      }
      return { subscription, invoice, paid };
    });
    await this.audit.record({
      workspaceId: actor.workspaceId,
      actorUserId: actor.userId,
      action: 'billing.subscription_started',
      targetType: 'subscription',
      targetId: result.subscription.id,
      metadata: { planId: plan.id, interval: input.interval, paid: result.paid },
    });
    return {
      subscription: await this.subscription(actor.workspaceId),
      invoice: {
        id: result.invoice.id,
        number: result.invoice.number,
        status: result.invoice.status,
        subtotalIrr: result.invoice.subtotalIrr.toString(),
        discountIrr: result.invoice.discountIrr.toString(),
        taxIrr: result.invoice.taxIrr.toString(),
        totalIrr: result.invoice.totalIrr.toString(),
        dueAt: result.invoice.dueAt,
      },
      paid: result.paid,
    };
  }

  async changePlan(
    actor: Actor,
    input: { planId: string; interval?: 'MONTHLY' | 'ANNUAL' },
  ): Promise<Record<string, unknown>> {
    const [current, next] = await Promise.all([
      this.prisma.subscription.findUnique({
        where: { workspaceId: actor.workspaceId },
        include: { plan: true },
      }),
      this.prisma.plan.findFirst({ where: { id: input.planId, isActive: true } }),
    ]);
    if (!current) {
      return this.subscribe(actor, {
        planId: input.planId,
        interval: input.interval ?? 'MONTHLY',
      });
    }
    if (!next) throw new AppException(ErrorCodes.PLAN_NOT_FOUND, 'Plan not found', 404);
    const now = Date.now();
    const periodStart = current.currentPeriodStart.getTime();
    const periodEnd = current.currentPeriodEnd.getTime();
    const total = Math.max(1, periodEnd - periodStart);
    const remaining = Math.max(0, Math.min(1, (periodEnd - now) / total));
    const newPrice = input.interval === 'ANNUAL' ? next.annualPriceIrr : next.monthlyPriceIrr;
    const ratio = BigInt(Math.round(remaining * 10_000));
    const credit = (current.priceIrr * ratio) / 10_000n;
    const charge = (newPrice * ratio) / 10_000n;
    const delta = charge - credit;
    const invoice = await this.prisma.$transaction(async (tx) => {
      let created: Awaited<ReturnType<typeof this.createInvoice>> | null = null;
      if (delta > 0n) {
        created = await this.createInvoice(tx, {
          workspaceId: actor.workspaceId,
          subscriptionId: current.id,
          description: `Change to ${next.name} (prorated)`,
          subtotalIrr: delta,
          periodStart: new Date(),
          periodEnd: current.currentPeriodEnd,
        });
        await this.debitWallet(
          tx,
          actor.workspaceId,
          created.totalIrr,
          'PLAN_CHANGE',
          `Change to ${next.key}`,
          `plan-change:${current.id}:${now}`,
        );
        await tx.invoice.update({
          where: { id: created.id },
          data: { status: 'PAID', paidAt: new Date() },
        });
      } else if (delta < 0n) {
        await this.creditWallet(
          tx,
          actor.workspaceId,
          -delta,
          'PLAN_CHANGE_CREDIT',
          `Downgrade to ${next.key}`,
          `plan-change-credit:${current.id}:${now}`,
        );
      }
      await tx.subscription.update({
        where: { id: current.id },
        data: { planId: next.id, priceIrr: newPrice, status: 'ACTIVE', graceEndsAt: null },
      });
      return created;
    });
    await this.audit.record({
      workspaceId: actor.workspaceId,
      actorUserId: actor.userId,
      action: 'billing.plan_changed',
      targetType: 'subscription',
      targetId: current.id,
      metadata: { from: current.planId, to: next.id, deltaIrr: delta.toString() },
    });
    const subscription = await this.subscription(actor.workspaceId);
    return {
      subscription,
      invoice: invoice
        ? {
            id: invoice.id,
            number: invoice.number,
            status: invoice.status,
            subtotalIrr: invoice.subtotalIrr.toString(),
            discountIrr: invoice.discountIrr.toString(),
            taxIrr: invoice.taxIrr.toString(),
            totalIrr: invoice.totalIrr.toString(),
            dueAt: invoice.dueAt,
          }
        : null,
      deltaIrr: delta.toString(),
    };
  }

  async cancel(actor: Actor, immediate = false) {
    const subscription = await this.prisma.subscription.findUnique({
      where: { workspaceId: actor.workspaceId },
    });
    if (!subscription) throw new AppException(ErrorCodes.NOT_FOUND, 'Subscription not found', 404);
    const updated = await this.prisma.subscription.update({
      where: { id: subscription.id },
      data: immediate
        ? { status: 'CANCELLED', cancelAtPeriodEnd: false }
        : { cancelAtPeriodEnd: true },
    });
    await this.audit.record({
      workspaceId: actor.workspaceId,
      actorUserId: actor.userId,
      action: 'billing.subscription_cancelled',
      targetType: 'subscription',
      targetId: subscription.id,
      metadata: { immediate },
    });
    return { ...updated, priceIrr: updated.priceIrr.toString() };
  }

  async invoices(workspaceId: string) {
    const items = await this.prisma.invoice.findMany({
      where: { workspaceId },
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: { items: true, payments: true },
    });
    return {
      items: items.map((invoice) => ({
        ...invoice,
        subtotalIrr: invoice.subtotalIrr.toString(),
        discountIrr: invoice.discountIrr.toString(),
        taxIrr: invoice.taxIrr.toString(),
        totalIrr: invoice.totalIrr.toString(),
        items: invoice.items.map((item) => ({
          ...item,
          unitPriceIrr: item.unitPriceIrr.toString(),
          amountIrr: item.amountIrr.toString(),
        })),
        payments: invoice.payments.map((payment) => ({
          ...payment,
          amountIrr: payment.amountIrr.toString(),
        })),
      })),
    };
  }

  async payInvoice(actor: Actor, invoiceId: string) {
    const result = await this.prisma.$transaction(async (tx) => {
      const invoice = await tx.invoice.findFirst({
        where: { id: invoiceId, workspaceId: actor.workspaceId },
        select: { id: true, totalIrr: true, status: true, subscriptionId: true },
      });
      if (!invoice) throw new AppException(ErrorCodes.INVOICE_NOT_FOUND, 'Invoice not found', 404);
      if (invoice.status === 'PAID') return { alreadyPaid: true, invoice };
      if (invoice.status === 'VOID') {
        throw new AppException(ErrorCodes.CONFLICT, 'Invoice is void', 409);
      }
      const existingPayment = await tx.payment.findUnique({
        where: { idempotencyKey: `invoice-payment:${invoice.id}` },
        select: { id: true },
      });
      if (existingPayment) return { alreadyPaid: true, invoice };
      await this.debitWallet(
        tx,
        actor.workspaceId,
        invoice.totalIrr,
        'INVOICE',
        `Invoice ${invoice.id}`,
        `invoice:${invoice.id}`,
      );
      const payment = await tx.payment.create({
        data: {
          workspaceId: actor.workspaceId,
          invoiceId: invoice.id,
          amountIrr: invoice.totalIrr,
          status: 'SUCCEEDED',
          method: 'GATEWAY',
          gatewayRef: `wallet_${randomToken(12)}`,
          idempotencyKey: `invoice-payment:${invoice.id}`,
          recordedById: actor.userId,
          paidAt: new Date(),
        },
      });
      await tx.invoice.update({
        where: { id: invoice.id },
        data: { status: 'PAID', paidAt: new Date() },
      });
      if (invoice.subscriptionId) {
        await tx.subscription.updateMany({
          where: { id: invoice.subscriptionId },
          data: { status: 'ACTIVE', graceEndsAt: null },
        });
      }
      return { alreadyPaid: false, invoice, payment };
    });
    await this.audit.record({
      workspaceId: actor.workspaceId,
      actorUserId: actor.userId,
      action: 'billing.invoice_paid',
      targetType: 'invoice',
      targetId: invoiceId,
      metadata: { alreadyPaid: result.alreadyPaid },
    });
    return {
      ok: true,
      invoiceId,
      alreadyPaid: result.alreadyPaid,
      balanceIrr: (await this.wallet(actor.workspaceId)).balanceIrr.toString(),
    };
  }

  async manualPayment(
    actor: { userId: string },
    workspaceId: string,
    input: { amountIrr: number; invoiceId?: string; reference?: string },
  ) {
    const amount = BigInt(Math.max(0, Math.round(input.amountIrr)));
    if (amount <= 0n) {
      throw new AppException(ErrorCodes.VALIDATION_FAILED, 'Amount must be positive', 400);
    }
    const result = await this.prisma.$transaction(async (tx) => {
      if (input.invoiceId) {
        const invoice = await tx.invoice.findFirst({
          where: { id: input.invoiceId, workspaceId },
          select: { id: true, status: true },
        });
        if (!invoice) {
          throw new AppException(ErrorCodes.INVOICE_NOT_FOUND, 'Invoice not found', 404);
        }
        await tx.invoice.update({
          where: { id: invoice.id },
          data: { status: 'PAID', paidAt: new Date() },
        });
      } else {
        await this.creditWallet(
          tx,
          workspaceId,
          amount,
          'MANUAL_TOPUP',
          'Manual payment',
          `manual:${workspaceId}:${Date.now()}`,
        );
      }
      return tx.payment.create({
        data: {
          workspaceId,
          invoiceId: input.invoiceId ?? null,
          amountIrr: amount,
          status: 'SUCCEEDED',
          method: 'MANUAL',
          gatewayRef: input.reference ? `manual_${input.reference}` : `manual_${randomToken(12)}`,
          idempotencyKey: `manual:${workspaceId}:${Date.now()}:${randomToken(6)}`,
          recordedById: actor.userId,
          paidAt: new Date(),
        },
      });
    });
    await this.audit.record({
      workspaceId,
      actorUserId: actor.userId,
      action: 'billing.manual_payment',
      targetType: 'payment',
      targetId: result.id,
      metadata: { amountIrr: amount.toString(), invoiceId: input.invoiceId ?? null },
    });
    return { ...result, amountIrr: result.amountIrr.toString() };
  }

  async refundPayment(actor: { userId: string }, paymentId: string, amountIrr?: number) {
    const payment = await this.prisma.payment.findUnique({
      where: { id: paymentId },
      select: { id: true, workspaceId: true, amountIrr: true, status: true },
    });
    if (!payment) throw new AppException(ErrorCodes.PAYMENT_NOT_FOUND, 'Payment not found', 404);
    if (payment.status !== 'SUCCEEDED') {
      throw new AppException(ErrorCodes.CONFLICT, 'Only successful payments can be refunded', 409);
    }
    const amount = BigInt(Math.max(0, Math.round(amountIrr ?? Number(payment.amountIrr))));
    if (amount <= 0n || amount > payment.amountIrr) {
      throw new AppException(ErrorCodes.VALIDATION_FAILED, 'Invalid refund amount', 400);
    }
    await this.prisma.$transaction(async (tx) => {
      await this.debitWallet(
        tx,
        payment.workspaceId,
        amount,
        'REFUND',
        `Refund ${payment.id}`,
        `refund:${payment.id}:${Date.now()}`,
      );
      await tx.payment.update({
        where: { id: payment.id },
        data: { status: 'REFUNDED' },
      });
    });
    await this.audit.record({
      workspaceId: payment.workspaceId,
      actorUserId: actor.userId,
      action: 'billing.payment_refunded',
      targetType: 'payment',
      targetId: payment.id,
      metadata: { amountIrr: amount.toString() },
    });
    return { ok: true, refundedIrr: amount.toString() };
  }

  async runRenewals(now = new Date()) {
    const subscriptions = await this.prisma.subscription.findMany({
      where: {
        status: { in: ['ACTIVE', 'GRACE'] as SubscriptionStatus[] },
        currentPeriodEnd: { lte: now },
      },
      include: { plan: true },
      take: 50,
    });
    let renewed = 0;
    let suspended = 0;
    for (const subscription of subscriptions) {
      if (subscription.cancelAtPeriodEnd) {
        await this.prisma.subscription.update({
          where: { id: subscription.id },
          data: { status: 'CANCELLED' },
        });
        continue;
      }
      if (
        subscription.status === 'GRACE' &&
        subscription.graceEndsAt &&
        subscription.graceEndsAt <= now
      ) {
        await this.prisma.subscription.update({
          where: { id: subscription.id },
          data: { status: 'SUSPENDED' },
        });
        await this.notifications
          .notify({
            workspaceId: subscription.workspaceId,
            type: 'INSUFFICIENT_BALANCE',
            dedupKey: `subscription-suspended:${subscription.id}`,
            metadata: { subscriptionId: subscription.id },
          })
          .catch(() => undefined);
        suspended += 1;
        continue;
      }
      const existingInvoice = await this.prisma.invoice.findFirst({
        where: {
          subscriptionId: subscription.id,
          periodStart: subscription.currentPeriodEnd,
        },
        select: { id: true },
      });
      if (existingInvoice) continue;
      const start = subscription.currentPeriodEnd;
      const end = new Date(start);
      end.setMonth(end.getMonth() + 1);
      const outcome = await this.prisma.$transaction(async (tx) => {
        const invoice = await this.createInvoice(tx, {
          workspaceId: subscription.workspaceId,
          subscriptionId: subscription.id,
          description: `${subscription.plan.name} renewal`,
          subtotalIrr: subscription.priceIrr,
          periodStart: start,
          periodEnd: end,
        });
        try {
          await this.debitWallet(
            tx,
            subscription.workspaceId,
            invoice.totalIrr,
            'SUBSCRIPTION',
            `Renewal ${subscription.plan.key}`,
            `invoice:${invoice.id}`,
          );
          await tx.invoice.update({
            where: { id: invoice.id },
            data: { status: 'PAID', paidAt: new Date() },
          });
          await tx.subscription.update({
            where: { id: subscription.id },
            data: {
              status: 'ACTIVE',
              currentPeriodStart: start,
              currentPeriodEnd: end,
              graceEndsAt: null,
            },
          });
          return 'renewed' as const;
        } catch (error) {
          if (!(error instanceof AppException)) throw error;
          await tx.subscription.update({
            where: { id: subscription.id },
            data: {
              status: 'GRACE',
              graceEndsAt: new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000),
            },
          });
          return 'grace' as const;
        }
      });
      if (outcome === 'renewed') renewed += 1;
      if (outcome === 'grace') {
        await this.notifications
          .notify({
            workspaceId: subscription.workspaceId,
            type: 'INSUFFICIENT_BALANCE',
            dedupKey: `subscription-grace:${subscription.id}:${start.toISOString()}`,
            metadata: { subscriptionId: subscription.id },
          })
          .catch(() => undefined);
      }
    }
    return { processed: subscriptions.length, renewed, suspended };
  }

  async adminPlans() {
    const items = await this.prisma.plan.findMany({ orderBy: { monthlyPriceIrr: 'asc' } });
    return {
      items: items.map((plan) => ({
        ...plan,
        monthlyPriceIrr: plan.monthlyPriceIrr.toString(),
        annualPriceIrr: plan.annualPriceIrr.toString(),
      })),
    };
  }

  async createPlan(input: {
    key: string;
    name: string;
    monthlyPriceIrr: number;
    annualPriceIrr: number;
    cpuMillicores: number;
    memoryMb: number;
    storageMb: number;
    backupMb: number;
    projectsLimit: number;
    servicesLimit: number;
    domainsLimit: number;
    membersLimit: number;
    description?: string;
  }) {
    const plan = await this.prisma.plan.create({
      data: {
        key: input.key,
        name: input.name,
        description: input.description ?? null,
        monthlyPriceIrr: BigInt(Math.max(0, Math.round(input.monthlyPriceIrr))),
        annualPriceIrr: BigInt(Math.max(0, Math.round(input.annualPriceIrr))),
        cpuMillicores: input.cpuMillicores,
        memoryMb: input.memoryMb,
        storageMb: input.storageMb,
        backupMb: input.backupMb,
        projectsLimit: input.projectsLimit,
        servicesLimit: input.servicesLimit,
        domainsLimit: input.domainsLimit,
        membersLimit: input.membersLimit,
      },
    });
    return {
      ...plan,
      monthlyPriceIrr: plan.monthlyPriceIrr.toString(),
      annualPriceIrr: plan.annualPriceIrr.toString(),
    };
  }

  async updatePlan(
    planId: string,
    input: Partial<{
      name: string;
      monthlyPriceIrr: number;
      annualPriceIrr: number;
      cpuMillicores: number;
      memoryMb: number;
      storageMb: number;
      projectsLimit: number;
      servicesLimit: number;
      domainsLimit: number;
      membersLimit: number;
      isActive: boolean;
    }>,
  ) {
    const plan = await this.prisma.plan.update({
      where: { id: planId },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.monthlyPriceIrr !== undefined
          ? { monthlyPriceIrr: BigInt(input.monthlyPriceIrr) }
          : {}),
        ...(input.annualPriceIrr !== undefined
          ? { annualPriceIrr: BigInt(input.annualPriceIrr) }
          : {}),
        ...(input.cpuMillicores !== undefined ? { cpuMillicores: input.cpuMillicores } : {}),
        ...(input.memoryMb !== undefined ? { memoryMb: input.memoryMb } : {}),
        ...(input.storageMb !== undefined ? { storageMb: input.storageMb } : {}),
        ...(input.projectsLimit !== undefined ? { projectsLimit: input.projectsLimit } : {}),
        ...(input.servicesLimit !== undefined ? { servicesLimit: input.servicesLimit } : {}),
        ...(input.domainsLimit !== undefined ? { domainsLimit: input.domainsLimit } : {}),
        ...(input.membersLimit !== undefined ? { membersLimit: input.membersLimit } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      },
    });
    return {
      ...plan,
      monthlyPriceIrr: plan.monthlyPriceIrr.toString(),
      annualPriceIrr: plan.annualPriceIrr.toString(),
    };
  }
}
