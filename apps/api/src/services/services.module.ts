import { Module } from '@nestjs/common';
import { ServicesController } from './services.controller';
import { ServicesService } from './services.service';
import { PrismaModule } from '../prisma/prisma.module';
import { AuthModule } from '../auth/auth.module';
import { AuditModule } from '../audit/audit.module';
import { AgentsModule } from '../agents/agents.module';
import { TemplatesModule } from '../templates/templates.module';
import { VariablesModule } from '../variables/variables.module';
import { RoutingModule } from '../routing/routing.module';
import { BillingModule } from '../billing/billing.module';

@Module({
  imports: [
    PrismaModule,
    AuthModule,
    AuditModule,
    AgentsModule,
    TemplatesModule,
    VariablesModule,
    RoutingModule,
    BillingModule,
  ],
  controllers: [ServicesController],
  providers: [ServicesService],
  exports: [ServicesService],
})
export class ServicesModule {}
