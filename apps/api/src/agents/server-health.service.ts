import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.module';

const HEARTBEAT_STALE_MS = 60_000;
const CHECK_INTERVAL_MS = 30_000;

/**
 * Marks servers offline when their agent has not sent a heartbeat. A stale
 * server is excluded from new placements; running workloads are never stopped
 * by this check.
 */
@Injectable()
export class ServerHealthService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ServerHealthService.name);
  private timer: NodeJS.Timeout | null = null;

  constructor(private readonly prisma: PrismaService) {}

  onModuleInit(): void {
    this.timer = setInterval(() => {
      void this.markStaleServers();
    }, CHECK_INTERVAL_MS);
    this.timer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  async markStaleServers(): Promise<number> {
    try {
      const cutoff = new Date(Date.now() - HEARTBEAT_STALE_MS);
      const result = await this.prisma.infrastructureServer.updateMany({
        where: {
          status: 'ONLINE',
          lastHeartbeatAt: { lt: cutoff },
        },
        data: { status: 'OFFLINE' },
      });
      if (result.count > 0) {
        this.logger.warn(`Marked ${result.count} server(s) offline after missed heartbeats`);
      }
      return result.count;
    } catch (error) {
      this.logger.error(
        `Failed to evaluate server heartbeats: ${error instanceof Error ? error.message : String(error)}`,
      );
      return 0;
    }
  }
}
