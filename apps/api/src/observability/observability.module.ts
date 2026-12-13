import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { AuthModule } from '../auth/auth.module';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { ObservabilityController, AlertsController } from './observability.controller';
import { ObservabilityService } from './observability.service';
import { TerminalGateway } from './terminal.gateway';
import { LokiService } from './loki.service';
import { InternalObservabilityController } from './internal-observability.controller';

@Module({
  imports: [PrismaModule, AuthModule, AuditModule, NotificationsModule],
  controllers: [ObservabilityController, AlertsController, InternalObservabilityController],
  providers: [ObservabilityService, TerminalGateway, LokiService],
  exports: [ObservabilityService, LokiService],
})
export class ObservabilityModule {}
