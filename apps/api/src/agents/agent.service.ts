import { Injectable } from '@nestjs/common';
import { OperationStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.module';
import { AuditService } from '../audit/audit.service';
import { AppException, ErrorCodes } from '../common/app-exception';
import { randomToken, sha256 } from '../common/security';
import type { AgentContext } from './agent.types';
import type { AgentHeartbeatDto, EnrollAgentDto } from './agent.dto';
import type { OperationResultDto } from '../infrastructure/operation.dto';
import { VariablesService } from '../variables/variables.service';
import { NotificationsService } from '../notifications/notifications.service';
import { DeploymentsService } from '../deployments/deployments.service';
import { RoutingService } from '../routing/routing.service';
import { BackupResultService } from '../backups/backup-result.service';

const PROTOCOL_VERSION = 1;
const HEARTBEAT_SECONDS = 15;

@Injectable()
export class AgentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly variables: VariablesService,
    private readonly notifications: NotificationsService,
    private readonly deployments: DeploymentsService,
    private readonly routing: RoutingService,
    private readonly backupResults: BackupResultService,
  ) {}

  async enroll(dto: EnrollAgentDto) {
    if (dto.protocolVersion !== PROTOCOL_VERSION) {
      throw new AppException(
        ErrorCodes.AGENT_PROTOCOL_MISMATCH,
        'Unsupported agent protocol version; upgrade the agent',
        400,
      );
    }
    const token = await this.prisma.agentEnrollmentToken.findUnique({
      where: { tokenHash: sha256(dto.token) },
      include: { server: { include: { agent: true } } },
    });
    if (!token || token.usedAt || token.expiresAt.getTime() < Date.now()) {
      throw new AppException(
        ErrorCodes.AGENT_ENROLLMENT_INVALID,
        'Enrollment token is invalid, used or expired',
        401,
      );
    }
    if (token.server.agent && !token.server.agent.revokedAt) {
      throw new AppException(
        ErrorCodes.AGENT_ALREADY_ENROLLED,
        'This server already has an active agent. Revoke it first to re-enroll.',
        409,
      );
    }

    const credential = `abha_${randomToken(40)}`;
    const capabilities = dto.capabilities;
    let agentId = '';

    await this.prisma.$transaction(async (tx) => {
      const claimed = await tx.agentEnrollmentToken.updateMany({
        where: { id: token.id, usedAt: null, expiresAt: { gt: new Date() } },
        data: { usedAt: new Date() },
      });
      if (claimed.count !== 1) {
        throw new AppException(
          ErrorCodes.AGENT_ENROLLMENT_INVALID,
          'Enrollment token already used',
          401,
        );
      }

      if (token.server.agent) {
        const updated = await tx.serverAgent.update({
          where: { id: token.server.agent.id },
          data: {
            credentialHash: sha256(credential),
            version: capabilities.agentVersion,
            lastSeenAt: new Date(),
            revokedAt: null,
          },
        });
        agentId = updated.id;
      } else {
        const created = await tx.serverAgent.create({
          data: {
            serverId: token.serverId,
            credentialHash: sha256(credential),
            version: capabilities.agentVersion,
            lastSeenAt: new Date(),
          },
        });
        agentId = created.id;
      }

      await tx.infrastructureServer.update({
        where: { id: token.serverId },
        data: {
          status: 'ONLINE',
          cpuMillicores: capabilities.cpuCores * 1000,
          memoryMb: capabilities.memoryMb,
          diskMb: capabilities.diskMb,
          arch: capabilities.arch,
          os: capabilities.os,
          agentVersion: capabilities.agentVersion,
          volumeQuotaBackend: capabilities.quotaBackend ?? 'unsupported',
          lastHeartbeatAt: new Date(),
        },
      });
    });

    await this.audit.record({
      action: 'agent.enrolled',
      targetType: 'infrastructure_server',
      targetId: token.serverId,
      metadata: { agentId, arch: capabilities.arch, agentVersion: capabilities.agentVersion },
    });

    return {
      serverId: token.serverId,
      agentId,
      credential,
      protocolVersion: PROTOCOL_VERSION,
      heartbeatIntervalSeconds: HEARTBEAT_SECONDS,
    };
  }

  async heartbeat(context: AgentContext, dto: AgentHeartbeatDto) {
    const previous = await this.prisma.infrastructureServer.findUnique({
      where: { id: context.serverId },
      select: { status: true },
    });
    const data: Prisma.InfrastructureServerUpdateInput = {
      status: 'ONLINE',
      lastHeartbeatAt: new Date(),
      agentVersion: dto.agentVersion,
    };
    if (dto.capabilities) {
      data.cpuMillicores = dto.capabilities.cpuCores * 1000;
      data.memoryMb = dto.capabilities.memoryMb;
      data.diskMb = dto.capabilities.diskMb;
      data.arch = dto.capabilities.arch;
      data.os = dto.capabilities.os;
      data.volumeQuotaBackend = dto.capabilities.quotaBackend ?? 'unsupported';
    }

    const [, server] = await this.prisma.$transaction([
      this.prisma.serverAgent.update({
        where: { id: context.agentId },
        data: { lastSeenAt: new Date(), version: dto.agentVersion },
      }),
      this.prisma.infrastructureServer.update({
        where: { id: context.serverId },
        data,
        select: { id: true, maintenanceMode: true, status: true },
      }),
    ]);

    if (dto.containers?.length) {
      await this.reconcileContainers(context.serverId, dto.containers);
    }
    if (previous?.status !== 'ONLINE') {
      const domain = await this.prisma.domain.findFirst({
        where: { service: { serverId: context.serverId, publiclyExposed: true, deletedAt: null } },
        select: { workspaceId: true },
      });
      if (domain) {
        await this.routing
          .requestReconcile(context.serverId, domain.workspaceId)
          .catch(() => undefined);
      }
    }

    return {
      ok: true,
      serverId: server.id,
      maintenanceMode: server.maintenanceMode,
      heartbeatIntervalSeconds: HEARTBEAT_SECONDS,
    };
  }

  private async reconcileContainers(
    serverId: string,
    containers: NonNullable<AgentHeartbeatDto['containers']>,
  ): Promise<void> {
    const ids = [...new Set(containers.map((container) => container.serviceId))];
    const owned = await this.prisma.service.findMany({
      where: { id: { in: ids }, serverId, deletedAt: null },
      select: { id: true },
    });
    const ownedIds = new Set(owned.map((service) => service.id));

    for (const report of containers) {
      if (!ownedIds.has(report.serviceId)) continue;
      let runtimeStatus: 'PROVISIONING' | 'RUNNING' | 'STOPPED' | 'UNHEALTHY' | 'FAILED' | null =
        null;
      if (report.oomKilled) runtimeStatus = 'FAILED';
      else if (report.state === 'running') {
        runtimeStatus = report.health === 'unhealthy' ? 'UNHEALTHY' : 'RUNNING';
      } else if (report.state === 'exited') {
        runtimeStatus = report.exitCode === 0 ? 'STOPPED' : 'FAILED';
      } else if (report.state === 'dead') runtimeStatus = 'FAILED';
      else if (report.state === 'paused') runtimeStatus = 'UNHEALTHY';
      else if (report.state === 'created' || report.state === 'restarting') {
        runtimeStatus = 'PROVISIONING';
      } else if (report.state === 'removing') runtimeStatus = 'STOPPED';
      if (!runtimeStatus) continue;

      await this.prisma.service.updateMany({
        where: { id: report.serviceId, serverId, deletedAt: null },
        data: {
          runtimeStatus,
          containerId: report.containerId,
          ...(runtimeStatus === 'RUNNING' ? { lastStartedAt: new Date(), lastError: null } : {}),
          ...(runtimeStatus === 'FAILED'
            ? {
                lastError: report.oomKilled
                  ? 'CONTAINER_OOM_KILLED'
                  : report.state === 'restarting'
                    ? 'CONTAINER_CRASH_LOOP'
                    : `Container exited with code ${report.exitCode}`,
              }
            : {}),
        },
      });
    }
  }

  async containerConfig(serverId: string, serviceId: string) {
    const service = await this.prisma.service.findFirst({
      where: { id: serviceId, serverId, deletedAt: null },
      select: {
        id: true,
        workspaceId: true,
        projectId: true,
        environmentId: true,
        containerName: true,
        image: true,
        cpuMillicores: true,
        memoryMb: true,
        internalPort: true,
        healthPath: true,
        runAsUser: true,
        command: true,
        configVersion: true,
      },
    });
    if (!service || !service.containerName) {
      throw new AppException(ErrorCodes.SERVICE_NOT_FOUND, 'Service not found on this agent', 404);
    }
    const [resolved, volumes] = await Promise.all([
      this.variables.resolveForService(service.id),
      this.prisma.volume.findMany({
        where: { serviceId: service.id, status: 'READY' },
        select: { id: true, mountPath: true, readOnly: true, workspaceId: true },
      }),
    ]);
    return {
      serviceId: service.id,
      workspaceId: service.workspaceId,
      projectId: service.projectId,
      environmentId: service.environmentId,
      containerName: service.containerName,
      image: service.image ?? '',
      cpuMillicores: service.cpuMillicores,
      memoryMb: service.memoryMb,
      internalPort: service.internalPort ?? 0,
      healthPath: service.healthPath ?? '',
      runAsUser: service.runAsUser ?? '',
      command: service.command ? service.command.split(/\s+/).filter(Boolean) : [],
      networkName: `abarhost-env-${service.environmentId}`,
      configVersion: resolved.configVersion,
      env: resolved.env,
      volumes: volumes
        .filter((volume) => volume.mountPath)
        .map((volume) => ({
          source: `/var/lib/abarhost/volumes/${volume.workspaceId}/${volume.id}`,
          destination: volume.mountPath as string,
          readOnly: volume.readOnly,
        })),
    };
  }

  async nextOperation(serverId: string) {
    const candidates = await this.prisma.operation.findMany({
      where: { serverId, status: 'PENDING' },
      orderBy: { createdAt: 'asc' },
      take: 20,
      select: { id: true, type: true, payload: true },
    });
    for (const candidate of candidates) {
      const payload = (candidate.payload ?? {}) as Record<string, unknown>;
      if (candidate.type === 'CREATE_SERVICE' && typeof payload.requiresVolumeId === 'string') {
        const volume = await this.prisma.volume.findUnique({
          where: { id: payload.requiresVolumeId },
          select: { status: true },
        });
        if (!volume || volume.status !== 'READY') continue;
      }

      const claimed = await this.prisma.operation.updateMany({
        where: { id: candidate.id, status: 'PENDING' },
        data: { status: 'RUNNING', startedAt: new Date(), attempts: { increment: 1 } },
      });
      if (claimed.count === 1) {
        return this.prisma.operation.findUnique({
          where: { id: candidate.id },
          select: {
            id: true,
            type: true,
            payload: true,
            attempts: true,
            createdAt: true,
            correlationId: true,
          },
        });
      }
    }
    return null;
  }

  async recordResult(serverId: string, operationId: string, dto: OperationResultDto) {
    const operation = await this.prisma.operation.findFirst({
      where: { id: operationId, serverId },
      select: {
        id: true,
        status: true,
        type: true,
        targetType: true,
        targetId: true,
        payload: true,
        errorCode: true,
        errorMessage: true,
      },
    });
    if (!operation) {
      throw new AppException(
        ErrorCodes.OPERATION_NOT_FOUND,
        'Operation not found for this agent',
        404,
      );
    }
    if (this.isTerminal(operation.status)) {
      return this.operationView(operation.id);
    }
    if (operation.status !== 'RUNNING') {
      throw new AppException(
        ErrorCodes.OPERATION_STATE_INVALID,
        'Operation must be claimed before reporting a result',
        409,
      );
    }

    const updated = await this.prisma.operation.updateMany({
      where: { id: operationId, status: 'RUNNING' },
      data: {
        status: dto.status,
        progress: dto.status === 'SUCCEEDED' ? 100 : 0,
        result: (dto.result ?? {}) as Prisma.InputJsonValue,
        errorCode: dto.errorCode ?? null,
        errorMessage: dto.errorMessage ?? null,
        finishedAt: new Date(),
      },
    });
    if (updated.count === 1) {
      await this.applyServiceResult(
        operation.type,
        operation.targetType,
        operation.targetId,
        operation.payload,
        dto,
      );
      if (operation.type === 'DEPLOY_RELEASE' && operation.targetId) {
        await this.deployments.markBuildResult(
          operation.targetId,
          dto.status === 'SUCCEEDED',
          (dto.result ?? {}) as Record<string, unknown>,
          dto.errorCode ?? undefined,
          dto.errorMessage ?? undefined,
        );
      }
      await this.applyVolumeResult(
        operation.type,
        operation.targetType,
        operation.targetId,
        operation.payload,
        dto,
      );
      if (operation.type === 'CREATE_BACKUP' && operation.targetId) {
        await this.backupResults.markBackupResult(
          operation.targetId,
          dto.status === 'SUCCEEDED',
          (dto.result ?? {}) as Record<string, unknown>,
          dto.errorCode ?? undefined,
          dto.errorMessage ?? undefined,
        );
      }
      if (operation.type === 'RESTORE_BACKUP') {
        const payload = (operation.payload ?? {}) as Record<string, unknown>;
        if (typeof payload.restoreId === 'string') {
          await this.backupResults.markRestoreResult(
            payload.restoreId,
            dto.status === 'SUCCEEDED',
            dto.errorMessage ?? dto.errorCode ?? undefined,
          );
        }
      }
    }
    return this.operationView(operation.id);
  }

  private async applyVolumeResult(
    type: string,
    targetType: string,
    volumeId: string | null,
    payload: Prisma.JsonValue,
    dto: OperationResultDto,
  ): Promise<void> {
    if (targetType !== 'volume' || !volumeId) return;
    const volume = await this.prisma.volume.findUnique({
      where: { id: volumeId },
      select: { id: true, workspaceId: true, serverId: true, sizeMb: true, status: true },
    });
    if (!volume) return;
    const payloadRecord = payload as Record<string, unknown> | null;
    const requestedSize = typeof payloadRecord?.sizeMb === 'number' ? payloadRecord.sizeMb : null;

    if (type === 'CREATE_VOLUME') {
      if (dto.status !== 'SUCCEEDED') {
        await this.prisma.volume.update({ where: { id: volume.id }, data: { status: 'FAILED' } });
        await this.releaseDiskMb(volume.serverId, volume.sizeMb);
        const serviceId =
          typeof payloadRecord?.serviceId === 'string' ? payloadRecord.serviceId : null;
        if (serviceId) {
          const service = await this.prisma.service.findUnique({
            where: { id: serviceId },
            select: { serverId: true, cpuMillicores: true, memoryMb: true },
          });
          await this.prisma.service.update({
            where: { id: serviceId },
            data: {
              runtimeStatus: 'FAILED',
              lastError: 'Persistent volume provisioning failed',
            },
          });
          await this.notifications
            .notify({
              workspaceId: volume.workspaceId,
              type: 'STORAGE_WARNING',
              dedupKey: `volume-failure:${volume.id}`,
              metadata: { volumeId: volume.id, serviceId },
            })
            .catch(() => undefined);
          await this.prisma.operation.updateMany({
            where: {
              targetType: 'service',
              targetId: serviceId,
              type: 'CREATE_SERVICE',
              status: { in: ['PENDING', 'RUNNING'] },
            },
            data: {
              status: 'FAILED',
              errorCode: 'VOLUME_PROVISION_FAILED',
              errorMessage: 'Persistent volume provisioning failed',
              finishedAt: new Date(),
            },
          });
          if (service?.serverId) {
            await this.prisma.infrastructureServer
              .update({
                where: { id: service.serverId },
                data: {
                  reservedCpuMillicores: { decrement: service.cpuMillicores },
                  reservedMemoryMb: { decrement: service.memoryMb },
                },
              })
              .catch(() => undefined);
          }
        }
        return;
      }
      await this.prisma.volume.update({ where: { id: volume.id }, data: { status: 'READY' } });
      return;
    }

    if (type === 'RESIZE_VOLUME') {
      if (dto.status === 'SUCCEEDED' && requestedSize && requestedSize > volume.sizeMb) {
        await this.prisma.volume.update({
          where: { id: volume.id },
          data: { sizeMb: requestedSize, status: 'READY' },
        });
        return;
      }
      await this.prisma.volume.update({
        where: { id: volume.id },
        data: { status: 'READY' },
      });
      if (requestedSize && requestedSize > volume.sizeMb) {
        await this.releaseDiskMb(volume.serverId, requestedSize - volume.sizeMb);
      }
      return;
    }

    if (type === 'DELETE_VOLUME') {
      if (dto.status !== 'SUCCEEDED') {
        await this.prisma.volume.update({ where: { id: volume.id }, data: { status: 'FAILED' } });
        return;
      }
      await this.prisma.volume.delete({ where: { id: volume.id } }).catch(() => undefined);
      await this.releaseDiskMb(volume.serverId, volume.sizeMb);
    }
  }

  private async releaseDiskMb(serverId: string | null, sizeMb: number): Promise<void> {
    if (!serverId || sizeMb <= 0) return;
    await this.prisma.infrastructureServer
      .update({
        where: { id: serverId },
        data: { reservedDiskMb: { decrement: sizeMb } },
      })
      .catch(() => undefined);
  }

  private async applyServiceResult(
    type: string,
    targetType: string,
    serviceId: string | null,
    payload: Prisma.JsonValue,
    dto: OperationResultDto,
  ): Promise<void> {
    if (targetType !== 'service' || !serviceId) return;
    if (type === 'FETCH_LOGS' || type === 'FETCH_METRICS' || type === 'EXEC_COMMAND') return;
    const service = await this.prisma.service.findUnique({
      where: { id: serviceId },
      select: {
        workspaceId: true,
        name: true,
        serverId: true,
        cpuMillicores: true,
        memoryMb: true,
        deletedAt: true,
      },
    });
    if (!service) return;
    const payloadRecord = payload as Record<string, unknown> | null;
    const deploymentId =
      typeof payloadRecord?.deploymentId === 'string' ? payloadRecord.deploymentId : null;
    const succeeded = dto.status === 'SUCCEEDED';
    if (type === 'DELETE_SERVICE') {
      if (!succeeded) return;
      if (!service.deletedAt) {
        await this.prisma.service.update({
          where: { id: serviceId },
          data: {
            runtimeStatus: 'STOPPED',
            deletedAt: new Date(),
            containerId: null,
            lastError: null,
          },
        });
        if (service.serverId) {
          await this.prisma.infrastructureServer
            .update({
              where: { id: service.serverId },
              data: {
                reservedCpuMillicores: { decrement: service.cpuMillicores },
                reservedMemoryMb: { decrement: service.memoryMb },
              },
            })
            .catch(() => undefined);
        }
      }
      return;
    }

    if (!succeeded) {
      const message = (dto.errorMessage ?? dto.errorCode ?? 'Container operation failed').slice(
        0,
        1000,
      );
      const nextStatus =
        type === 'STOP_SERVICE' || type === 'RESTART_SERVICE' || type === 'APPLY_CONFIG'
          ? 'UNHEALTHY'
          : 'FAILED';
      await this.prisma.service.update({
        where: { id: serviceId },
        data: { runtimeStatus: nextStatus, lastError: message },
      });
      if (type === 'CREATE_SERVICE') {
        const hour = new Date().toISOString().slice(0, 13);
        await this.notifications
          .notify({
            workspaceId: service.workspaceId,
            type: 'SERVICE_UNHEALTHY',
            dedupKey: `service-failure:${serviceId}:${hour}`,
            metadata: { serviceId, name: service.name, error: message },
          })
          .catch(() => undefined);
      }
      if (type === 'APPLY_CONFIG' && deploymentId) {
        await this.deployments.markApplyResult(
          deploymentId,
          false,
          dto.errorMessage ?? dto.errorCode ?? 'Container start failed',
        );
      }
      if (type === 'CREATE_SERVICE' && service.serverId) {
        await this.prisma.infrastructureServer
          .update({
            where: { id: service.serverId },
            data: {
              reservedCpuMillicores: { decrement: service.cpuMillicores },
              reservedMemoryMb: { decrement: service.memoryMb },
            },
          })
          .catch(() => undefined);
      }
      return;
    }

    if (type === 'APPLY_CONFIG' && deploymentId) {
      await this.deployments.markApplyResult(deploymentId, true);
    }
    if (
      type === 'CREATE_SERVICE' ||
      type === 'APPLY_CONFIG' ||
      type === 'START_SERVICE' ||
      type === 'RESTART_SERVICE'
    ) {
      const result = (dto.result ?? {}) as Record<string, unknown>;
      const containerId = typeof result.containerId === 'string' ? result.containerId : undefined;
      const imageDigest = typeof result.imageDigest === 'string' ? result.imageDigest : undefined;
      const configVersion =
        typeof result.configVersion === 'number' ? result.configVersion : undefined;
      await this.prisma.service.update({
        where: { id: serviceId },
        data: {
          runtimeStatus: 'RUNNING',
          lastStartedAt: new Date(),
          lastError: null,
          ...(containerId ? { containerId } : {}),
          ...(imageDigest ? { imageDigest } : {}),
          ...(configVersion ? { appliedConfigVersion: configVersion } : {}),
        },
      });
      return;
    }
    if (type === 'STOP_SERVICE') {
      await this.prisma.service.update({
        where: { id: serviceId },
        data: { runtimeStatus: 'STOPPED', lastError: null },
      });
    }
  }

  private isTerminal(status: OperationStatus): boolean {
    return status === 'SUCCEEDED' || status === 'FAILED' || status === 'CANCELLED';
  }

  private async operationView(operationId: string) {
    return this.prisma.operation.findUniqueOrThrow({
      where: { id: operationId },
      select: {
        id: true,
        type: true,
        status: true,
        progress: true,
        attempts: true,
        errorCode: true,
        errorMessage: true,
        result: true,
        finishedAt: true,
      },
    });
  }
}
