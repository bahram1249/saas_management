import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { SecurityModule } from '../security/security.module';
import { BackupStorageModule } from '../backups/backup-storage.module';
import { ServicesModule } from '../services/services.module';
import { ManagedService } from './managed.service';
import { MinioAdminService } from './minio-admin.service';
import { ManagedAdminController } from './managed-admin.controller';
import { ManagedController } from './managed.controller';

@Module({
  imports: [PrismaModule, SecurityModule, BackupStorageModule, ServicesModule],
  controllers: [ManagedAdminController, ManagedController],
  providers: [ManagedService, MinioAdminService],
  exports: [ManagedService],
})
export class ManagedModule {}
