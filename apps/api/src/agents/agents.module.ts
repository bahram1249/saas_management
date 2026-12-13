import { Module } from '@nestjs/common';
import { AgentEnrollmentController, AgentGatewayController } from './agent.controller';
import { AgentService } from './agent.service';
import { AgentAuthGuard } from './agent-auth.guard';
import { ServerHealthService } from './server-health.service';
import { OperationSweeperService } from './operation-sweeper.service';
import { PlacementService } from './placement.service';
import { VariablesModule } from '../variables/variables.module';
import { PrismaModule } from '../prisma/prisma.module';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { DeploymentsModule } from '../deployments/deployments.module';
import { RoutingModule } from '../routing/routing.module';
import { BackupStorageModule } from '../backups/backup-storage.module';

@Module({
  imports: [
    PrismaModule,
    AuditModule,
    VariablesModule,
    NotificationsModule,
    DeploymentsModule,
    RoutingModule,
    BackupStorageModule,
  ],
  controllers: [AgentEnrollmentController, AgentGatewayController],
  providers: [
    AgentService,
    AgentAuthGuard,
    ServerHealthService,
    OperationSweeperService,
    PlacementService,
  ],
  exports: [PlacementService],
})
export class AgentsModule {}
