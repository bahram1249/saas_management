import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { AuditModule } from '../audit/audit.module';
import { SecurityModule } from '../security/security.module';
import { ServicesModule } from '../services/services.module';
import { VariablesModule } from '../variables/variables.module';
import { BackupStorageModule } from './backup-storage.module';
import { BackupsController } from './backups.controller';
import { InternalBackupsController } from './internal-backups.controller';
import { BackupsService } from './backups.service';

@Module({
  imports: [
    PrismaModule,
    AuditModule,
    SecurityModule,
    ServicesModule,
    VariablesModule,
    BackupStorageModule,
  ],
  controllers: [BackupsController, InternalBackupsController],
  providers: [BackupsService],
  exports: [BackupsService],
})
export class BackupsModule {}
