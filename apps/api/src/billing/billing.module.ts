import { Module } from '@nestjs/common';
import { BillingController, PaymentSimulatorController } from './billing.controller';
import { BillingAdminController } from './billing-admin.controller';
import { InternalBillingController } from './internal-billing.controller';
import { BillingService } from './billing.service';
import { EntitlementsService } from './entitlements.service';
import { PrismaModule } from '../prisma/prisma.module';
import { AuthModule } from '../auth/auth.module';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [PrismaModule, AuthModule, AuditModule, NotificationsModule],
  controllers: [
    BillingController,
    PaymentSimulatorController,
    BillingAdminController,
    InternalBillingController,
  ],
  providers: [BillingService, EntitlementsService],
  exports: [BillingService, EntitlementsService],
})
export class BillingModule {}
