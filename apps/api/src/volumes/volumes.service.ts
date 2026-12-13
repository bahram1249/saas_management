import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.module';
import { AuditService } from '../audit/audit.service';
import { AppException, ErrorCodes } from '../common/app-exception';
import { EntitlementsService } from '../billing/entitlements.service';
import { randomToken } from '../common/security';
import { validMount } from './volumes.dto';
import type {
  AttachVolumeDto,
  CreateVolumeDto,
  ResizeVolumeDto,
  WriteVolumeFileDto,
} from './volumes.dto';

interface Actor {
  userId: string;
  workspaceId: string;
}

const volumeSelect = {
  id: true,
  name: true,
  sizeMb: true,
  usedMb: true,
  mountPath: true,
  readOnly: true,
  status: true,
  quotaBackend: true,
  serviceId: true,
  serverId: true,
  createdAt: true,
  updatedAt: true,
  service: { select: { id: true, name: true, slug: true } },
  server: { select: { id: true, name: true } },
} satisfies Prisma.VolumeSelect;

@Injectable()
export class VolumesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly entitlements: EntitlementsService,
  ) {}

  async list(workspaceId: string, serviceId?: string) {
    const items = await this.prisma.volume.findMany({
      where: { workspaceId, ...(serviceId ? { serviceId } : {}) },
      orderBy: { createdAt: 'asc' },
      select: volumeSelect,
    });
    return { items };
  }

  async create(actor: Actor, dto: CreateVolumeDto) {
    await this.entitlements.assertStorage(actor.workspaceId, dto.sizeMb);
    if (!validMount(dto.mountPath)) {
      throw new AppException(ErrorCodes.VALIDATION_FAILED, 'Unsafe mount path', 400);
    }
    const service = await this.prisma.service.findFirst({
      where: { id: dto.serviceId, workspaceId: actor.workspaceId, deletedAt: null },
      select: {
        id: true,
        serverId: true,
        server: {
          select: {
            id: true,
            status: true,
            diskMb: true,
            reservedDiskMb: true,
            volumeQuotaBackend: true,
          },
        },
      },
    });
    if (!service) throw new AppException(ErrorCodes.SERVICE_NOT_FOUND, 'Service not found', 404);
    if (!service.server || service.server.status !== 'ONLINE') {
      throw new AppException(ErrorCodes.SERVER_OFFLINE, 'Service server is not online', 409);
    }
    if (
      service.server.volumeQuotaBackend !== 'loopback-ext4' &&
      service.server.volumeQuotaBackend !== 'xfs-project'
    ) {
      throw new AppException(
        ErrorCodes.QUOTA_UNSUPPORTED,
        'This server does not support verified storage quota enforcement',
        409,
      );
    }
    const existing = await this.prisma.volume.findUnique({
      where: { workspaceId_name: { workspaceId: actor.workspaceId, name: dto.name } },
      select: { id: true },
    });
    if (existing) {
      throw new AppException(ErrorCodes.CONFLICT, 'A volume with this name already exists', 409);
    }

    const server = service.server;
    const reserved = await this.prisma.infrastructureServer.updateMany({
      where: {
        id: server.id,
        status: 'ONLINE',
        volumeQuotaBackend: { in: ['loopback-ext4', 'xfs-project'] },
        reservedDiskMb: { lte: server.diskMb - dto.sizeMb },
      },
      data: { reservedDiskMb: { increment: dto.sizeMb } },
    });
    if (reserved.count !== 1) {
      throw new AppException(ErrorCodes.NO_CAPACITY, 'Server has insufficient disk capacity', 409);
    }

    try {
      const volume = await this.prisma.$transaction(async (tx) => {
        const created = await tx.volume.create({
          data: {
            workspaceId: actor.workspaceId,
            serviceId: service.id,
            serverId: server.id,
            name: dto.name,
            sizeMb: dto.sizeMb,
            mountPath: dto.mountPath,
            readOnly: dto.readOnly ?? false,
            status: 'CREATING',
            quotaBackend: server.volumeQuotaBackend,
          },
          select: volumeSelect,
        });
        await tx.service.update({
          where: { id: service.id },
          data: { configVersion: { increment: 1 } },
        });
        const operation = await tx.operation.create({
          data: {
            workspaceId: actor.workspaceId,
            serverId: server.id,
            actorUserId: actor.userId,
            type: 'CREATE_VOLUME',
            status: 'PENDING',
            targetType: 'volume',
            targetId: created.id,
            idempotencyKey: `create-volume:${created.id}`,
            correlationId: randomToken(12),
            payload: {
              volumeId: created.id,
              workspaceId: actor.workspaceId,
              sizeMb: dto.sizeMb,
              mountPath: dto.mountPath,
            } satisfies Prisma.InputJsonValue,
          },
          select: { id: true, type: true, status: true },
        });
        return { created, operation };
      });
      await this.audit.record({
        workspaceId: actor.workspaceId,
        actorUserId: actor.userId,
        action: 'volume.created',
        targetType: 'volume',
        targetId: volume.created.id,
        metadata: {
          name: dto.name,
          sizeMb: dto.sizeMb,
          serviceId: service.id,
          operationId: volume.operation.id,
        },
      });
      return { ...volume.created, operationId: volume.operation.id };
    } catch (error) {
      await this.releaseDisk(server.id, dto.sizeMb);
      throw error;
    }
  }

  async attach(actor: Actor, volumeId: string, dto: AttachVolumeDto) {
    if (!validMount(dto.mountPath)) {
      throw new AppException(ErrorCodes.VALIDATION_FAILED, 'Unsafe mount path', 400);
    }
    const volume = await this.prisma.volume.findFirst({
      where: { id: volumeId, workspaceId: actor.workspaceId },
    });
    if (!volume) throw new AppException(ErrorCodes.VOLUME_NOT_FOUND, 'Volume not found', 404);
    if (volume.serviceId) {
      throw new AppException(ErrorCodes.VOLUME_IN_USE, 'Volume is already attached', 409);
    }
    if (volume.status !== 'READY') {
      throw new AppException(ErrorCodes.VOLUME_NOT_FOUND, 'Volume is not ready', 409);
    }
    const service = await this.prisma.service.findFirst({
      where: { id: dto.serviceId, workspaceId: actor.workspaceId, deletedAt: null },
      select: { id: true, serverId: true },
    });
    if (!service) throw new AppException(ErrorCodes.SERVICE_NOT_FOUND, 'Service not found', 404);
    if (service.serverId !== volume.serverId) {
      throw new AppException(
        ErrorCodes.VOLUME_SERVER_MISMATCH,
        'Volume and service are on different servers',
        409,
      );
    }
    const updated = await this.prisma.$transaction(async (tx) => {
      const result = await tx.volume.update({
        where: { id: volume.id },
        data: {
          serviceId: service.id,
          mountPath: dto.mountPath,
          readOnly: dto.readOnly ?? false,
        },
        select: volumeSelect,
      });
      await tx.service.update({
        where: { id: service.id },
        data: { configVersion: { increment: 1 } },
      });
      return result;
    });
    await this.audit.record({
      workspaceId: actor.workspaceId,
      actorUserId: actor.userId,
      action: 'volume.attached',
      targetType: 'volume',
      targetId: volume.id,
      metadata: { serviceId: service.id, mountPath: dto.mountPath },
    });
    return updated;
  }

  async detach(actor: Actor, volumeId: string) {
    const volume = await this.prisma.volume.findFirst({
      where: { id: volumeId, workspaceId: actor.workspaceId },
    });
    if (!volume) throw new AppException(ErrorCodes.VOLUME_NOT_FOUND, 'Volume not found', 404);
    if (!volume.serviceId) return { ok: true };
    const serviceId = volume.serviceId;
    await this.prisma.$transaction([
      this.prisma.volume.update({
        where: { id: volume.id },
        data: { serviceId: null, mountPath: null, readOnly: false },
      }),
      this.prisma.service.update({
        where: { id: serviceId },
        data: { configVersion: { increment: 1 } },
      }),
    ]);
    await this.audit.record({
      workspaceId: actor.workspaceId,
      actorUserId: actor.userId,
      action: 'volume.detached',
      targetType: 'volume',
      targetId: volume.id,
      metadata: { serviceId },
    });
    return { ok: true };
  }

  async resize(actor: Actor, volumeId: string, dto: ResizeVolumeDto) {
    const volume = await this.prisma.volume.findFirst({
      where: { id: volumeId, workspaceId: actor.workspaceId },
      select: {
        id: true,
        sizeMb: true,
        status: true,
        serviceId: true,
        serverId: true,
      },
    });
    if (!volume) throw new AppException(ErrorCodes.VOLUME_NOT_FOUND, 'Volume not found', 404);
    if (volume.status !== 'READY') {
      throw new AppException(ErrorCodes.CONFLICT, 'Volume is not ready', 409);
    }
    if (dto.sizeMb <= volume.sizeMb) {
      throw new AppException(ErrorCodes.VALIDATION_FAILED, 'New size must be larger', 400);
    }
    if (volume.serviceId) {
      throw new AppException(ErrorCodes.VOLUME_IN_USE, 'Detach the volume before resizing it', 409);
    }
    if (!volume.serverId) {
      throw new AppException(ErrorCodes.VOLUME_NOT_FOUND, 'Volume has no server', 409);
    }

    const server = await this.prisma.infrastructureServer.findUnique({
      where: { id: volume.serverId },
      select: { id: true, status: true, diskMb: true, volumeQuotaBackend: true },
    });
    if (!server) throw new AppException(ErrorCodes.SERVER_NOT_FOUND, 'Server not found', 404);
    if (
      server.status !== 'ONLINE' ||
      (server.volumeQuotaBackend !== 'loopback-ext4' && server.volumeQuotaBackend !== 'xfs-project')
    ) {
      throw new AppException(
        ErrorCodes.QUOTA_UNSUPPORTED,
        'This server cannot resize quota-backed volumes',
        409,
      );
    }

    const extraMb = dto.sizeMb - volume.sizeMb;
    const reserved = await this.prisma.infrastructureServer.updateMany({
      where: {
        id: server.id,
        status: 'ONLINE',
        volumeQuotaBackend: { in: ['loopback-ext4', 'xfs-project'] },
        reservedDiskMb: { lte: server.diskMb - extraMb },
      },
      data: { reservedDiskMb: { increment: extraMb } },
    });
    if (reserved.count !== 1) {
      throw new AppException(ErrorCodes.NO_CAPACITY, 'Server has insufficient disk capacity', 409);
    }

    try {
      const operation = await this.prisma.$transaction(async (tx) => {
        await tx.volume.update({
          where: { id: volume.id },
          data: { status: 'EXPANDING' },
        });
        return tx.operation.create({
          data: {
            workspaceId: actor.workspaceId,
            serverId: server.id,
            actorUserId: actor.userId,
            type: 'RESIZE_VOLUME',
            status: 'PENDING',
            targetType: 'volume',
            targetId: volume.id,
            idempotencyKey: `resize-volume:${volume.id}:${dto.sizeMb}:${Date.now()}`,
            correlationId: randomToken(12),
            payload: {
              volumeId: volume.id,
              workspaceId: actor.workspaceId,
              previousSizeMb: volume.sizeMb,
              sizeMb: dto.sizeMb,
            } satisfies Prisma.InputJsonValue,
          },
          select: { id: true, type: true, status: true },
        });
      });
      await this.audit.record({
        workspaceId: actor.workspaceId,
        actorUserId: actor.userId,
        action: 'volume.resize_requested',
        targetType: 'volume',
        targetId: volume.id,
        metadata: { previousSizeMb: volume.sizeMb, sizeMb: dto.sizeMb, operationId: operation.id },
      });
      return { ...operation, volumeId: volume.id };
    } catch (error) {
      await this.releaseDisk(server.id, extraMb);
      throw error;
    }
  }

  private validFilePath(value: string, allowEmpty: boolean): boolean {
    if (value === '') return allowEmpty;
    if (value.length > 500 || value.includes('\0') || value.startsWith('/')) return false;
    return !value.split('/').some((segment) => segment === '..');
  }

  private async queueFileOperation(
    actor: Actor,
    volumeId: string,
    type: 'LIST_VOLUME_FILES' | 'READ_VOLUME_FILE' | 'WRITE_VOLUME_FILE' | 'DELETE_VOLUME_FILE',
    path: string,
    extra: Record<string, unknown> = {},
  ) {
    const volume = await this.prisma.volume.findFirst({
      where: { id: volumeId, workspaceId: actor.workspaceId },
      select: { id: true, serverId: true, status: true, name: true },
    });
    if (!volume) throw new AppException(ErrorCodes.VOLUME_NOT_FOUND, 'Volume not found', 404);
    if (!volume.serverId) {
      throw new AppException(ErrorCodes.VOLUME_NOT_FOUND, 'Volume has no server', 409);
    }
    if (volume.status !== 'READY') {
      throw new AppException(ErrorCodes.CONFLICT, 'Volume is not ready', 409);
    }
    const operation = await this.prisma.operation.create({
      data: {
        workspaceId: actor.workspaceId,
        serverId: volume.serverId,
        actorUserId: actor.userId,
        type,
        status: 'PENDING',
        targetType: 'volume',
        targetId: volume.id,
        idempotencyKey: `volume-files:${volume.id}:${randomToken(12)}`,
        correlationId: randomToken(12),
        payload: {
          volumeId: volume.id,
          workspaceId: actor.workspaceId,
          path,
          ...extra,
        } satisfies Prisma.InputJsonValue,
      },
      select: { id: true, type: true, status: true, createdAt: true },
    });
    await this.audit.record({
      workspaceId: actor.workspaceId,
      actorUserId: actor.userId,
      action: 'volume.files_requested',
      targetType: 'volume',
      targetId: volume.id,
      metadata: { operationId: operation.id, operationType: type, path },
    });
    return { ...operation, volumeId: volume.id };
  }

  async listFiles(actor: Actor, volumeId: string, path = '') {
    if (!this.validFilePath(path, true)) {
      throw new AppException(ErrorCodes.VALIDATION_FAILED, 'Unsafe file path', 400);
    }
    return this.queueFileOperation(actor, volumeId, 'LIST_VOLUME_FILES', path);
  }

  async readFile(actor: Actor, volumeId: string, path: string) {
    if (!this.validFilePath(path, false)) {
      throw new AppException(ErrorCodes.VALIDATION_FAILED, 'Unsafe file path', 400);
    }
    return this.queueFileOperation(actor, volumeId, 'READ_VOLUME_FILE', path);
  }

  async writeFile(actor: Actor, volumeId: string, dto: WriteVolumeFileDto) {
    if (!this.validFilePath(dto.path, false)) {
      throw new AppException(ErrorCodes.VALIDATION_FAILED, 'Unsafe file path', 400);
    }
    if (!/^[A-Za-z0-9+/]*={0,2}$/.test(dto.contentBase64)) {
      throw new AppException(ErrorCodes.VALIDATION_FAILED, 'Content must be base64', 400);
    }
    return this.queueFileOperation(actor, volumeId, 'WRITE_VOLUME_FILE', dto.path, {
      contentBase64: dto.contentBase64,
    });
  }

  async deleteFile(actor: Actor, volumeId: string, path: string) {
    if (!this.validFilePath(path, false)) {
      throw new AppException(ErrorCodes.VALIDATION_FAILED, 'Unsafe file path', 400);
    }
    return this.queueFileOperation(actor, volumeId, 'DELETE_VOLUME_FILE', path);
  }

  async fileOperation(actor: Actor, volumeId: string, operationId: string) {
    const volume = await this.prisma.volume.findFirst({
      where: { id: volumeId, workspaceId: actor.workspaceId },
      select: { id: true },
    });
    if (!volume) throw new AppException(ErrorCodes.VOLUME_NOT_FOUND, 'Volume not found', 404);
    const operation = await this.prisma.operation.findFirst({
      where: { id: operationId, targetType: 'volume', targetId: volumeId },
      select: {
        id: true,
        type: true,
        status: true,
        result: true,
        errorCode: true,
        errorMessage: true,
        createdAt: true,
        finishedAt: true,
      },
    });
    if (!operation)
      throw new AppException(ErrorCodes.OPERATION_NOT_FOUND, 'Operation not found', 404);
    return operation;
  }

  async remove(actor: Actor, volumeId: string) {
    const volume = await this.prisma.volume.findFirst({
      where: { id: volumeId, workspaceId: actor.workspaceId },
    });
    if (!volume) throw new AppException(ErrorCodes.VOLUME_NOT_FOUND, 'Volume not found', 404);
    if (volume.serviceId) {
      throw new AppException(ErrorCodes.VOLUME_IN_USE, 'Detach the volume before deleting it', 409);
    }
    if (!volume.serverId) {
      throw new AppException(ErrorCodes.VOLUME_NOT_FOUND, 'Volume has no server', 409);
    }
    await this.prisma.volume.update({
      where: { id: volume.id },
      data: { status: 'DELETING' },
    });
    const operation = await this.prisma.operation.create({
      data: {
        workspaceId: actor.workspaceId,
        serverId: volume.serverId,
        actorUserId: actor.userId,
        type: 'DELETE_VOLUME',
        status: 'PENDING',
        targetType: 'volume',
        targetId: volume.id,
        idempotencyKey: `delete-volume:${volume.id}:${Date.now()}`,
        correlationId: randomToken(12),
        payload: {
          volumeId: volume.id,
          workspaceId: actor.workspaceId,
          sizeMb: volume.sizeMb,
        } satisfies Prisma.InputJsonValue,
      },
      select: { id: true, type: true, status: true },
    });
    await this.audit.record({
      workspaceId: actor.workspaceId,
      actorUserId: actor.userId,
      action: 'volume.delete_requested',
      targetType: 'volume',
      targetId: volume.id,
      metadata: { operationId: operation.id },
    });
    return { ...operation, volumeId: volume.id };
  }

  private async releaseDisk(serverId: string, sizeMb: number) {
    await this.prisma.infrastructureServer
      .update({
        where: { id: serverId },
        data: { reservedDiskMb: { decrement: sizeMb } },
      })
      .catch(() => undefined);
  }
}
