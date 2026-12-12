import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.module';

const OP_TIMEOUT_MS = 15 * 60 * 1000;
const SWEEP_INTERVAL_MS = 30_000;

/**
 * Requeues operations that were claimed by an agent but never completed.
 * Retries are bounded by maxAttempts; after that the operation fails and the
 * error is visible to the operator. Safe to run from multiple API instances
 * because transitions are conditional on the current status.
 */
@Injectable()
export class OperationSweeperService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(OperationSweeperService.name);
  private timer: NodeJS.Timeout | null = null;

  constructor(private readonly prisma: PrismaService) {}

  onModuleInit(): void {
    this.timer = setInterval(() => {
      void this.sweep();
    }, SWEEP_INTERVAL_MS);
    this.timer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  async sweep(now: Date = new Date()): Promise<{ retried: number; failed: number }> {
    const cutoff = new Date(now.getTime() - OP_TIMEOUT_MS);
    let retried = 0;
    let failed = 0;

    const stale = await this.prisma.operation.findMany({
      where: {
        status: 'RUNNING',
        OR: [{ startedAt: { lt: cutoff } }, { startedAt: null }],
      },
      select: { id: true, attempts: true, maxAttempts: true },
      take: 100,
    });

    for (const operation of stale) {
      if (operation.attempts < operation.maxAttempts) {
        const result = await this.prisma.operation.updateMany({
          where: { id: operation.id, status: 'RUNNING' },
          data: {
            status: 'PENDING',
            startedAt: null,
            progress: 0,
            errorCode: null,
            errorMessage: null,
          },
        });
        retried += result.count;
      } else {
        const result = await this.prisma.operation.updateMany({
          where: { id: operation.id, status: 'RUNNING' },
          data: {
            status: 'FAILED',
            progress: 0,
            errorCode: 'OPERATION_TIMEOUT',
            errorMessage: 'The agent did not complete the operation within the deadline.',
            finishedAt: now,
          },
        });
        failed += result.count;
      }
    }

    if (retried || failed) {
      this.logger.warn(`Operation sweep: ${retried} retried, ${failed} failed after timeout`);
    }
    return { retried, failed };
  }
}
