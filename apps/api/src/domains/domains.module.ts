import { Module } from '@nestjs/common';
import { DomainsController } from './domains.controller';
import { DomainsService } from './domains.service';
import { CertificatesService } from './certificates.service';
import { AcmeService } from './acme.service';
import { AcmeChallengeController } from './acme-challenge.controller';
import { InternalJobsController } from './internal-jobs.controller';
import { PrismaModule } from '../prisma/prisma.module';
import { AuthModule } from '../auth/auth.module';
import { AuditModule } from '../audit/audit.module';
import { SecurityModule } from '../security/security.module';
import { RoutingModule } from '../routing/routing.module';
import { BillingModule } from '../billing/billing.module';

@Module({
  imports: [PrismaModule, AuthModule, AuditModule, SecurityModule, RoutingModule, BillingModule],
  controllers: [DomainsController, AcmeChallengeController, InternalJobsController],
  providers: [DomainsService, CertificatesService, AcmeService],
  exports: [DomainsService, CertificatesService],
})
export class DomainsModule {}
