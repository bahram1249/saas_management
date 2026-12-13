import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.module';
import { NotificationsService } from '../notifications/notifications.service';
import { BackupStorageService } from './backup-storage.service';

@Injectable()
export class BackupResultService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly storage: BackupStorageService,
  ) {}

  async markBackupResult(
    backupId: string,
    succeeded: boolean,
    result: Record<string, unknown>,
    errorCode?: string,
    errorMessage?: string,
  ): Promise<void> {
    const backup = await this.prisma.backup.findUnique({
      where: { id: backupId },
      select: {
        id: true,
        workspaceId: true,
        serviceId: true,
        policyId: true,
      },
    });
    if (!backup) return;
    if (!succeeded) {
      await this.prisma.backup.update({
        where: { id: backupId },
        data: {
          status: 'FAILED',
          errorCode: errorCode ?? 'BACKUP_FAILED',
          errorMessage: (errorMessage ?? 'Backup failed').slice(0, 1000),
          completedAt: new Date(),
        },
      });
      await this.notifications
        .notify({
          workspaceId: backup.workspaceId,
          type: 'BACKUP_FAILED',
          dedupKey: `backup-failed:${backup.id}`,
          metadata: { backupId: backup.id, serviceId: backup.serviceId },
        })
        .catch(() => undefined);
      return;
    }
    const sizeBytes =
      typeof result.sizeBytes === 'number'
        ? BigInt(Math.max(0, Math.round(result.sizeBytes)))
        : null;
    const checksum = typeof result.checksum === 'string' ? result.checksum : null;
    await this.prisma.backup.update({
      where: { id: backupId },
      data: {
        status: 'SUCCEEDED',
        sizeBytes,
        checksum,
        completedAt: new Date(),
        errorCode: null,
        errorMessage: null,
      },
    });
    if (backup.policyId) {
      const policy = await this.prisma.backupPolicy.findUnique({
        where: { id: backup.policyId },
        select: { intervalHours: true },
      });
      const interval = policy?.intervalHours ?? 24;
      await this.prisma.backupPolicy.update({
        where: { id: backup.policyId },
        data: {
          lastRunAt: new Date(),
          nextRunAt: new Date(Date.now() + interval * 60 * 60 * 1000),
        },
      });
      await this.applyRetention(backup.serviceId, backup.workspaceId);
    }
  }

  async markRestoreResult(
    restoreId: string,
    succeeded: boolean,
    errorMessage?: string,
  ): Promise<void> {
    const restore = await this.prisma.backupRestore.findUnique({
      where: { id: restoreId },
      select: {
        id: true,
        backupId: true,
        workspaceId: true,
        targetServiceId: true,
      },
    });
    if (!restore) return;
    await this.prisma.backupRestore.update({
      where: { id: restoreId },
      data: {
        status: succeeded ? 'SUCCEEDED' : 'FAILED',
        errorMessage: succeeded ? null : (errorMessage ?? 'Restore failed').slice(0, 1000),
        completedAt: new Date(),
      },
    });
    if (succeeded) {
      await this.prisma.backup.update({
        where: { id: restore.backupId },
        data: { restoreCount: { increment: 1 } },
      });
      return;
    }
    await this.notifications
      .notify({
        workspaceId: restore.workspaceId,
        type: 'BACKUP_FAILED',
        dedupKey: `restore-failed:${restore.id}`,
        metadata: {
          backupId: restore.backupId,
          targetServiceId: restore.targetServiceId,
        },
      })
      .catch(() => undefined);
  }

  async applyRetention(serviceId: string, workspaceId: string): Promise<number> {
    const policy = await this.prisma.backupPolicy.findUnique({
      where: { serviceId },
      select: { retentionDays: true, maxBackups: true },
    });
    const retentionDays = policy?.retentionDays ?? 14;
    const maxBackups = policy?.maxBackups ?? 10;
    const cutoff = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);
    const backups = await this.prisma.backup.findMany({
      where: { workspaceId, serviceId, status: 'SUCCEEDED' },
      orderBy: { createdAt: 'desc' },
      select: { id: true, storageKey: true, createdAt: true },
    });
    const stale = backups.filter(
      (backup, index) => backup.createdAt < cutoff || index >= maxBackups,
    );
    for (const backup of stale) {
      if (backup.storageKey) await this.storage.delete(backup.storageKey);
      await this.prisma.backup.update({
        where: { id: backup.id },
        data: { status: 'DELETED' },
      });
    }
    return stale.length;
  }
}
