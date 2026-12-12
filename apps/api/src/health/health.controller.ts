import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { PrismaService } from '../prisma/prisma.module';
import { Public } from '../common/decorators/public.decorator';

@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Public()
  @Get()
  async health() {
    let db = 'up';
    try {
      await this.prisma.$queryRaw`SELECT 1`;
    } catch {
      db = 'down';
    }
    return {
      status: db === 'up' ? 'ok' : 'degraded',
      db,
      version: '0.1.0',
      uptimeSeconds: Math.round(process.uptime()),
      untrustedWorkloadsEnabled: process.env.PLATFORM_ALLOW_UNTRUSTED_WORKLOADS === 'true',
      timestamp: new Date().toISOString(),
    };
  }
}
