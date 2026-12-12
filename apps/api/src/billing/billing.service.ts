import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.module';
import { AuditService } from '../audit/audit.service';
import { AppException, ErrorCodes } from '../common/app-exception';
import { randomToken } from '../common/security';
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
    const wallet = await this.wallet(workspaceId);
    const payments = await this.prisma.payment.findMany({
      where: { workspaceId },
      orderBy: { createdAt: 'desc' },
      take: 20,
      select: paymentSelect,
    });
    return {
      balanceIrr: wallet.balanceIrr.toString(),
      payments: payments.map((payment) => this.presentPayment(payment)),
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
}
