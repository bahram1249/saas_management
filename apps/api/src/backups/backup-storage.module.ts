import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { SecurityModule } from '../security/security.module';
import { BackupStorageService } from './backup-storage.service';
import { BackupResultService } from './backup-result.service';

@Module({
  imports: [PrismaModule, NotificationsModule, SecurityModule],
  providers: [BackupStorageService, BackupResultService],
  exports: [BackupStorageService, BackupResultService],
})
export class BackupStorageModule {}
