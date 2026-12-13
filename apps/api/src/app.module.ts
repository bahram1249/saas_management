import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { AppThrottlerGuard } from './common/throttler.guard';
import { join } from 'node:path';
import { validateEnv } from './config/env';
import { PrismaModule } from './prisma/prisma.module';
import { AuditModule } from './audit/audit.module';
import { AuthModule } from './auth/auth.module';
import { WorkspacesModule } from './workspaces/workspaces.module';
import { ProjectsModule } from './projects/projects.module';
import { ApiTokensModule } from './api-tokens/api-tokens.module';
import { AdminModule } from './admin/admin.module';
import { InfrastructureModule } from './infrastructure/infrastructure.module';
import { AgentsModule } from './agents/agents.module';
import { ServicesModule } from './services/services.module';
import { VariablesModule } from './variables/variables.module';
import { VolumesModule } from './volumes/volumes.module';
import { DomainsModule } from './domains/domains.module';
import { BackupsModule } from './backups/backups.module';
import { ManagedModule } from './managed/managed.module';
import { RoutingModule } from './routing/routing.module';
import { ObservabilityModule } from './observability/observability.module';
import { BillingModule } from './billing/billing.module';
import { NotificationsModule } from './notifications/notifications.module';
import { DeploymentsModule } from './deployments/deployments.module';
import { TemplatesModule } from './templates/templates.module';
import { MailModule } from './mail/mail.module';
import { SecurityModule } from './security/security.module';
import { HealthModule } from './health/health.module';
import { MetricsModule } from './metrics/metrics.module';
import { MetricsInterceptor } from './metrics/metrics.interceptor';
import { AuthGuard } from './auth/auth.guard';
import { CsrfGuard } from './common/csrf.guard';

@Module({
  imports: [
    SecurityModule,
    MailModule,
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      envFilePath: [join(process.cwd(), '.env'), join(process.cwd(), '../../.env')],
      validate: validateEnv,
    }),
    ThrottlerModule.forRoot([{ name: 'default', ttl: 60_000, limit: 300 }]),
    PrismaModule,
    AuditModule,
    AuthModule,
    WorkspacesModule,
    ProjectsModule,
    ApiTokensModule,
    AdminModule,
    InfrastructureModule,
    AgentsModule,
    ServicesModule,
    VariablesModule,
    VolumesModule,
    DomainsModule,
    BackupsModule,
    ManagedModule,
    RoutingModule,
    ObservabilityModule,
    BillingModule,
    NotificationsModule,
    DeploymentsModule,
    TemplatesModule,
    HealthModule,
    MetricsModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: CsrfGuard },
    { provide: APP_GUARD, useClass: AppThrottlerGuard },
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_INTERCEPTOR, useClass: MetricsInterceptor },
  ],
})
export class AppModule {}
