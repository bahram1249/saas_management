import { Module } from '@nestjs/common';
import { BillingController, PaymentSimulatorController } from './billing.controller';
import { BillingService } from './billing.service';
import { PrismaModule } from '../prisma/prisma.module';
import { AuthModule } from '../auth/auth.module';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [PrismaModule, AuthModule, AuditModule],
  controllers: [BillingController, PaymentSimulatorController],
  providers: [BillingService],
  exports: [BillingService],
})
export class BillingModule {}
