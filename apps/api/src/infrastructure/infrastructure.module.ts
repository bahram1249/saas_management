import { Module } from '@nestjs/common';
import { AdminOperationsController, AdminServersController } from './infrastructure.controller';
import { InfrastructureService } from './infrastructure.service';
import { PrismaModule } from '../prisma/prisma.module';
import { AuthModule } from '../auth/auth.module';
import { AuditModule } from '../audit/audit.module';
import { AgentsModule } from '../agents/agents.module';

@Module({
  imports: [PrismaModule, AuthModule, AuditModule, AgentsModule],
  controllers: [AdminServersController, AdminOperationsController],
  providers: [InfrastructureService],
  exports: [InfrastructureService],
})
export class InfrastructureModule {}
