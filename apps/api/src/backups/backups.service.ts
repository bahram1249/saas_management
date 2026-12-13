import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomBytes } from 'node:crypto';
import { Prisma, BackupStrategy } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.module';
import { AuditService } from '../audit/audit.service';
import { EncryptionService } from '../security/encryption.service';
import { BackupStorageService } from './backup-storage.service';
import { AppException, ErrorCodes } from '../common/app-exception';
import { randomToken } from '../common/security';
import { ServicesService } from '../services/services.service';
import { VariablesService } from '../variables/variables.service';

interface Actor {
  userId: string;
  workspaceId: string;
}

const POSTGRES_COMMAND = 'pg_dump --clean --if-exists -U "$POSTGRES_USER" -d "$POSTGRES_DB"';

@Injectable()
export class BackupsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly encryption: EncryptionService,
    private readonly storage: BackupStorageService,
    private readonly services: ServicesService,
    private readonly variables: VariablesService,
    private readonly config: ConfigService,
  ) {}

  private async requireService(workspaceId: string, projectId: string, serviceId: string) {
    const service = await this.prisma.service.findFirst({
      where: { id: serviceId, workspaceId, projectId, deletedAt: null },
      select: {
        id: true,
        name: true,
        workspaceId: true,
        projectId: true,
        environmentId: true,
        serverId: true,
        containerId: true,
        containerName: true,
        image: true,
        kind: true,
        runtimeStatus: true,
        cpuMillicores: true,
        memoryMb: true,
        internalPort: true,
        runAsUser: true,
        command: true,
        healthPath: true,
      },
    });
    if (!service) throw new AppException(ErrorCodes.SERVICE_NOT_FOUND, 'Service not found', 404);
    return service;
  }

  private strategyFor(service: { image: string | null }, hasVolume: boolean): BackupStrategy {
    if ((service.image ?? '').toLowerCase().includes('postgres')) return 'NATIVE_LOGICAL';
    if (hasVolume) return 'VOLUME_SNAPSHOT';
    throw new AppException(
      ErrorCodes.BACKUP_UNSUPPORTED,
      'This service does not support backups yet',
      409,
    );
  }

  async list(workspaceId: string, projectId: string, serviceId?: string) {
    const where: Prisma.BackupWhereInput = {
      workspaceId,
      ...(serviceId ? { serviceId } : {}),
      ...(projectId ? { service: { projectId } } : {}),
    };
    const items = await this.prisma.backup.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 100,
      select: {
        id: true,
        serviceId: true,
        status: true,
        strategy: true,
        sizeBytes: true,
        checksum: true,
        restoreCount: true,
        errorCode: true,
        errorMessage: true,
        startedAt: true,
        completedAt: true,
        createdAt: true,
        policyId: true,
        service: { select: { name: true } },
        restores: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: { status: true, targetServiceId: true, createdAt: true },
        },
      },
    });
    const totalBytes = items
      .filter((item) => item.status === 'SUCCEEDED')
      .reduce((sum, item) => sum + Number(item.sizeBytes ?? 0n), 0);
    const rate = Number(this.config.get<string>('BACKUP_COST_IRR_PER_GB_MONTH') ?? 0);
    const monthlyCostIrr = Math.round((totalBytes / 1024 ** 3) * rate);
    return {
      items: items.map((item) => ({
        ...item,
        sizeBytes: item.sizeBytes?.toString() ?? null,
      })),
      summary: {
        totalBytes: String(totalBytes),
        monthlyCostIrr,
        currency: 'IRR',
      },
    };
  }

  async create(actor: Actor, projectId: string, serviceId: string, policyId?: string) {
    const service = await this.requireService(actor.workspaceId, projectId, serviceId);
    if (!service.serverId) {
      throw new AppException(ErrorCodes.SERVER_OFFLINE, 'Service has no online server', 409);
    }
    const active = await this.prisma.backup.findFirst({
      where: { serviceId, status: { in: ['PENDING', 'RUNNING'] } },
      select: { id: true },
    });
    if (active) {
      throw new AppException(
        ErrorCodes.BACKUP_IN_PROGRESS,
        'A backup is already running for this service',
        409,
      );
    }
    const volume = await this.prisma.volume.findFirst({
      where: { serviceId, status: 'READY' },
      select: { id: true, mountPath: true, sizeMb: true },
    });
    const strategy = this.strategyFor(service, Boolean(volume));
    const key = randomBytes(32);
    const backupId = randomToken(16).replaceAll('-', '');
    const storageKey = `workspaces/${actor.workspaceId}/services/${serviceId}/${backupId}.enc`;
    const uploadUrl = await this.storage.presignPut(storageKey);
    const payload = {
      backupId,
      serviceId,
      workspaceId: actor.workspaceId,
      strategy,
      containerId: service.containerId ?? '',
      volumePath: volume ? `/var/lib/abarhost/volumes/${actor.workspaceId}/${volume.id}` : '',
      command: strategy === 'NATIVE_LOGICAL' ? POSTGRES_COMMAND : '',
      encryptionKey: key.toString('base64'),
      uploadUrl,
    };
    const backup = await this.prisma.$transaction(async (tx) => {
      const created = await tx.backup.create({
        data: {
          id: backupId,
          workspaceId: actor.workspaceId,
          serviceId,
          status: 'PENDING',
          strategy,
          storageKey,
          encryptionKeyEncrypted: this.encryption.encrypt(key.toString('base64')),
          requestedByUserId: actor.userId,
          policyId: policyId ?? null,
        },
        select: { id: true, status: true, strategy: true, createdAt: true },
      });
      await tx.operation.create({
        data: {
          workspaceId: actor.workspaceId,
          serverId: service.serverId,
          actorUserId: actor.userId,
          type: 'CREATE_BACKUP',
          status: 'PENDING',
          targetType: 'backup',
          targetId: backupId,
          idempotencyKey: `backup:${backupId}`,
          correlationId: randomToken(12),
          payload: payload satisfies Prisma.InputJsonValue,
        },
      });
      return created;
    });
    await this.audit.record({
      workspaceId: actor.workspaceId,
      actorUserId: actor.userId,
      action: 'backup.created',
      targetType: 'backup',
      targetId: backup.id,
      metadata: { serviceId, strategy, policyId: policyId ?? null },
    });
    return { ...backup, strategy };
  }

  async restore(
    actor: Actor,
    projectId: string,
    serviceId: string,
    backupId: string,
    targetServiceId?: string,
  ) {
    const backup = await this.prisma.backup.findFirst({
      where: {
        id: backupId,
        workspaceId: actor.workspaceId,
        serviceId,
        service: { projectId },
        status: 'SUCCEEDED',
      },
      select: {
        id: true,
        strategy: true,
        storageKey: true,
        encryptionKeyEncrypted: true,
        checksum: true,
      },
    });
    if (!backup?.storageKey || !backup.encryptionKeyEncrypted) {
      throw new AppException(ErrorCodes.BACKUP_NOT_FOUND, 'Backup not found', 404);
    }
    const target = await this.requireService(
      actor.workspaceId,
      projectId,
      targetServiceId ?? serviceId,
    );
    if (!target.serverId) {
      throw new AppException(ErrorCodes.SERVER_OFFLINE, 'Target service has no server', 409);
    }
    const downloadUrl = await this.storage.presignGet(backup.storageKey);
    const targetVolume = await this.prisma.volume.findFirst({
      where: { serviceId: target.id, status: 'READY' },
      select: { id: true },
    });
    const restore = await this.prisma.$transaction(async (tx) => {
      const created = await tx.backupRestore.create({
        data: {
          backupId: backup.id,
          workspaceId: actor.workspaceId,
          targetServiceId: target.id,
          status: 'PENDING',
        },
        select: { id: true, status: true, targetServiceId: true, createdAt: true },
      });
      if (
        backup.strategy === 'VOLUME_SNAPSHOT' ||
        (target.containerId && target.runtimeStatus === 'RUNNING')
      ) {
        await tx.operation.create({
          data: {
            workspaceId: actor.workspaceId,
            serverId: target.serverId,
            actorUserId: actor.userId,
            type: 'RESTORE_BACKUP',
            status: 'PENDING',
            targetType: 'backup',
            targetId: backup.id,
            idempotencyKey: `restore:${created.id}`,
            correlationId: randomToken(12),
            payload: {
              restoreId: created.id,
              backupId: backup.id,
              serviceId: target.id,
              workspaceId: actor.workspaceId,
              strategy: backup.strategy,
              containerId: target.containerId ?? '',
              volumePath: targetVolume
                ? `/var/lib/abarhost/volumes/${actor.workspaceId}/${targetVolume.id}`
                : '',
              command: backup.strategy === 'NATIVE_LOGICAL' ? POSTGRES_COMMAND : '',
              downloadUrl,
              encryptionKey: this.encryption.decrypt(backup.encryptionKeyEncrypted!),
              checksum: backup.checksum ?? '',
            } satisfies Prisma.InputJsonValue,
          },
        });
        await tx.backupRestore.update({
          where: { id: created.id },
          data: { status: 'RUNNING', startedAt: new Date() },
        });
      }
      return created;
    });
    await this.audit.record({
      workspaceId: actor.workspaceId,
      actorUserId: actor.userId,
      action: 'backup.restore_requested',
      targetType: 'backup',
      targetId: backup.id,
      metadata: { serviceId: target.id, restoreId: restore.id },
    });
    return restore;
  }

  async restoreToNew(actor: Actor, projectId: string, serviceId: string, backupId: string) {
    const backup = await this.prisma.backup.findFirst({
      where: { id: backupId, workspaceId: actor.workspaceId, serviceId, status: 'SUCCEEDED' },
      select: { id: true },
    });
    if (!backup) {
      throw new AppException(ErrorCodes.BACKUP_NOT_FOUND, 'Backup not found', 404);
    }
    const service = await this.requireService(actor.workspaceId, projectId, serviceId);
    const volume = await this.prisma.volume.findFirst({
      where: { serviceId, status: 'READY' },
      select: { mountPath: true, sizeMb: true },
    });
    const resolved = await this.variables.resolveForService(serviceId);
    const env = Object.entries(resolved.env).map(([key, value]) => ({
      key,
      value,
      secret: false,
    }));
    const cloned = await this.services.create(
      actor,
      projectId,
      service.environmentId,
      {
        name: `${service.name} restore ${new Date().toISOString().slice(0, 10)}`,
        image: service.image ?? 'nginx:1.27-alpine',
        cpuMillicores: service.cpuMillicores,
        memoryMb: service.memoryMb,
        internalPort: service.internalPort ?? undefined,
        runAsUser: service.runAsUser ?? undefined,
        healthPath: service.healthPath ?? undefined,
      },
      {
        env,
        command: service.command ?? null,
        ...(volume && volume.mountPath
          ? { volume: { sizeMb: volume.sizeMb, mountPath: volume.mountPath } }
          : {}),
      },
    );
    const restore = await this.prisma.backupRestore.create({
      data: {
        backupId: backup.id,
        workspaceId: actor.workspaceId,
        targetServiceId: cloned.id,
        status: 'PENDING',
      },
      select: { id: true, status: true, targetServiceId: true, createdAt: true },
    });
    return { restore, service: cloned };
  }

  async processPendingRestores(limit = 10) {
    const pending = await this.prisma.backupRestore.findMany({
      where: { status: 'PENDING' },
      orderBy: { createdAt: 'asc' },
      take: limit,
      select: {
        id: true,
        workspaceId: true,
        backupId: true,
        targetServiceId: true,
        backup: {
          select: {
            strategy: true,
            storageKey: true,
            encryptionKeyEncrypted: true,
            checksum: true,
          },
        },
      },
    });
    let started = 0;
    for (const restore of pending) {
      const service = await this.prisma.service.findUnique({
        where: { id: restore.targetServiceId },
        select: { id: true, serverId: true, containerId: true, runtimeStatus: true },
      });
      if (!service?.serverId) continue;
      if (
        restore.backup.strategy !== 'VOLUME_SNAPSHOT' &&
        (!service.containerId || service.runtimeStatus !== 'RUNNING')
      ) {
        continue;
      }
      if (!restore.backup.storageKey || !restore.backup.encryptionKeyEncrypted) continue;
      const volume = await this.prisma.volume.findFirst({
        where: { serviceId: service.id, status: 'READY' },
        select: { id: true },
      });
      const downloadUrl = await this.storage.presignGet(restore.backup.storageKey);
      await this.prisma.$transaction([
        this.prisma.operation.create({
          data: {
            workspaceId: restore.workspaceId,
            serverId: service.serverId,
            type: 'RESTORE_BACKUP',
            status: 'PENDING',
            targetType: 'backup',
            targetId: restore.backupId,
            idempotencyKey: `restore:${restore.id}`,
            correlationId: randomToken(12),
            payload: {
              restoreId: restore.id,
              backupId: restore.backupId,
              serviceId: service.id,
              workspaceId: restore.workspaceId,
              strategy: restore.backup.strategy,
              containerId: service.containerId ?? '',
              volumePath: volume
                ? `/var/lib/abarhost/volumes/${restore.workspaceId}/${volume.id}`
                : '',
              command: restore.backup.strategy === 'NATIVE_LOGICAL' ? POSTGRES_COMMAND : '',
              downloadUrl,
              encryptionKey: this.encryption.decrypt(restore.backup.encryptionKeyEncrypted!),
              checksum: restore.backup.checksum ?? '',
            } satisfies Prisma.InputJsonValue,
          },
        }),
        this.prisma.backupRestore.update({
          where: { id: restore.id },
          data: { status: 'RUNNING', startedAt: new Date() },
        }),
      ]);
      started += 1;
    }
    return { pending: pending.length, started };
  }

  async getPolicy(workspaceId: string, projectId: string, serviceId: string) {
    await this.requireService(workspaceId, projectId, serviceId);
    return this.prisma.backupPolicy.findUnique({ where: { serviceId } });
  }

  async upsertPolicy(
    actor: Actor,
    projectId: string,
    serviceId: string,
    input: {
      enabled: boolean;
      intervalHours: number;
      retentionDays: number;
      maxBackups: number;
    },
  ) {
    await this.requireService(actor.workspaceId, projectId, serviceId);
    return this.prisma.backupPolicy.upsert({
      where: { serviceId },
      create: {
        workspaceId: actor.workspaceId,
        serviceId,
        enabled: input.enabled,
        intervalHours: input.intervalHours,
        retentionDays: input.retentionDays,
        maxBackups: input.maxBackups,
        nextRunAt: new Date(Date.now() + input.intervalHours * 60 * 60 * 1000),
        createdById: actor.userId,
      },
      update: {
        enabled: input.enabled,
        intervalHours: input.intervalHours,
        retentionDays: input.retentionDays,
        maxBackups: input.maxBackups,
        nextRunAt: input.enabled
          ? new Date(Date.now() + input.intervalHours * 60 * 60 * 1000)
          : null,
      },
    });
  }

  async runDuePolicies(now = new Date()) {
    const policies = await this.prisma.backupPolicy.findMany({
      where: {
        enabled: true,
        OR: [{ nextRunAt: null }, { nextRunAt: { lte: now } }],
      },
      select: {
        id: true,
        workspaceId: true,
        serviceId: true,
        createdById: true,
        service: { select: { projectId: true } },
      },
      take: 20,
    });
    let started = 0;
    for (const policy of policies) {
      try {
        await this.create(
          {
            userId: policy.createdById ?? '',
            workspaceId: policy.workspaceId,
          },
          policy.service.projectId,
          policy.serviceId,
          policy.id,
        );
        await this.prisma.backupPolicy.update({
          where: { id: policy.id },
          data: { lastRunAt: now },
        });
        started += 1;
      } catch {
        // Capacity/backup-in-progress failures are retried on the next run.
      }
    }
    return { due: policies.length, started };
  }
}
