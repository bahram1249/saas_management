import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OperationType, Prisma, ServiceKind } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.module';
import { AuditService } from '../audit/audit.service';
import { AppException, ErrorCodes } from '../common/app-exception';
import { randomToken } from '../common/security';
import { randomSlug, slugify } from '../common/slug';
import { PlacementService } from '../agents/placement.service';
import type { CreateServiceDto } from './services.dto';
import { TemplatesService } from '../templates/templates.service';
import { EncryptionService } from '../security/encryption.service';
import { VariablesService } from '../variables/variables.service';
import { RoutingService } from '../routing/routing.service';
import { EntitlementsService } from '../billing/entitlements.service';
import type { CreateFromTemplateDto } from '../templates/templates.dto';

interface Actor {
  userId: string;
  workspaceId: string;
}

interface ProvisionEnv {
  key: string;
  value: string;
  secret: boolean;
}

interface ProvisionOptions {
  templateId?: string;
  command?: string | null;
  env?: ProvisionEnv[];
  volume?: { sizeMb: number; mountPath: string } | null;
}

const serviceSelect = {
  id: true,
  name: true,
  slug: true,
  kind: true,
  ownership: true,
  runtimeStatus: true,
  image: true,
  imageDigest: true,
  cpuMillicores: true,
  memoryMb: true,
  internalPort: true,
  runAsUser: true,
  command: true,
  healthPath: true,
  publiclyExposed: true,
  containerId: true,
  containerName: true,
  configVersion: true,
  appliedConfigVersion: true,
  currentDeploymentId: true,
  lastError: true,
  lastStartedAt: true,
  deletedAt: true,
  createdAt: true,
  updatedAt: true,
  projectId: true,
  environmentId: true,
  serverId: true,
  environment: { select: { id: true, name: true, slug: true, kind: true } },
  server: {
    select: { id: true, name: true, status: true, volumeQuotaBackend: true },
  },
} satisfies Prisma.ServiceSelect;

type ServiceRow = Prisma.ServiceGetPayload<{ select: typeof serviceSelect }>;

function mapService(service: ServiceRow) {
  return service;
}

@Injectable()
export class ServicesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly placement: PlacementService,
    private readonly templates: TemplatesService,
    private readonly encryption: EncryptionService,
    private readonly variables: VariablesService,
    private readonly routing: RoutingService,
    private readonly config: ConfigService,
    private readonly entitlements: EntitlementsService,
  ) {}

  private async createPlatformSubdomain(
    workspaceId: string,
    serviceId: string,
    slug: string,
  ): Promise<void> {
    const bases = this.routing.platformBaseDomains();
    if (bases.length === 0) return;
    const base = bases[0];
    const label = `${slug}-${serviceId.slice(-6)}`
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 63);
    if (!label) return;
    const fqdn = `${label}.${base}`;
    try {
      await this.prisma.domain.create({
        data: {
          workspaceId,
          serviceId,
          fqdn,
          status: 'ACTIVE',
          verificationToken: randomToken(18),
          isPlatformSubdomain: true,
          verifiedAt: new Date(),
        },
      });
    } catch {
      // A collision on the generated label is non-fatal; the service remains
      // reachable through its container and custom domains.
    }
  }

  async setExposure(actor: Actor, projectId: string, serviceId: string, publiclyExposed: boolean) {
    const service = await this.prisma.service.findFirst({
      where: { id: serviceId, workspaceId: actor.workspaceId, projectId, deletedAt: null },
      select: { id: true, serverId: true, publiclyExposed: true },
    });
    if (!service) throw new AppException(ErrorCodes.SERVICE_NOT_FOUND, 'Service not found', 404);
    const updated = await this.prisma.service.update({
      where: { id: serviceId },
      data: { publiclyExposed },
      select: serviceSelect,
    });
    if (publiclyExposed) {
      await this.createPlatformSubdomain(actor.workspaceId, serviceId, updated.slug);
    }
    await this.routing.requestReconcile(service.serverId, actor.workspaceId, actor.userId);
    await this.audit.record({
      workspaceId: actor.workspaceId,
      actorUserId: actor.userId,
      action: publiclyExposed ? 'service.exposed' : 'service.unexposed',
      targetType: 'service',
      targetId: serviceId,
      metadata: { previous: service.publiclyExposed, publiclyExposed },
    });
    return mapService(updated);
  }

  async list(workspaceId: string, projectId: string) {
    await this.requireProject(workspaceId, projectId);
    const items = await this.prisma.service.findMany({
      where: { workspaceId, projectId, deletedAt: null },
      orderBy: { createdAt: 'asc' },
      select: {
        ...serviceSelect,
        _count: { select: { volumes: true, backups: true } },
      },
    });
    return {
      items: items.map((item) => ({ ...mapService(item), volumeCount: item._count.volumes })),
    };
  }

  async detail(workspaceId: string, projectId: string, serviceId: string) {
    const service = await this.prisma.service.findFirst({
      where: { id: serviceId, workspaceId, projectId, deletedAt: null },
      select: serviceSelect,
    });
    if (!service) throw new AppException(ErrorCodes.SERVICE_NOT_FOUND, 'Service not found', 404);
    return mapService(service);
  }

  async create(
    actor: Actor,
    projectId: string,
    environmentId: string,
    dto: CreateServiceDto,
    options: ProvisionOptions = {},
  ) {
    await this.requireEnvironment(actor.workspaceId, projectId, environmentId);
    await this.entitlements.assertServiceCreate(actor.workspaceId, {
      cpuMillicores: dto.cpuMillicores,
      memoryMb: dto.memoryMb,
    });
    const kind = dto.kind ?? 'CUSTOM';
    const role = kind === 'DATABASE' ? 'DATABASE' : 'APPLICATION';
    const eligible = await this.placement.eligible({
      cpuMillicores: dto.cpuMillicores,
      memoryMb: dto.memoryMb,
      role,
    });
    if (eligible.length === 0) {
      throw new AppException(
        ErrorCodes.NO_CAPACITY,
        'No server has enough capacity for this service',
        409,
      );
    }

    let reservedServerId: string | null = null;
    try {
      for (const candidate of eligible) {
        const reserved = await this.prisma.infrastructureServer.updateMany({
          where: {
            id: candidate.id,
            status: 'ONLINE',
            maintenanceMode: false,
            reservedCpuMillicores: { lte: candidate.cpuMillicores - dto.cpuMillicores },
            reservedMemoryMb: { lte: candidate.memoryMb - dto.memoryMb },
          },
          data: {
            reservedCpuMillicores: { increment: dto.cpuMillicores },
            reservedMemoryMb: { increment: dto.memoryMb },
          },
        });
        if (reserved.count === 1) {
          reservedServerId = candidate.id;
          break;
        }
      }
    } catch (error) {
      throw error;
    }
    if (!reservedServerId) {
      throw new AppException(
        ErrorCodes.NO_CAPACITY,
        'No server has enough capacity for this service',
        409,
      );
    }

    let reservedDiskMb = 0;
    let volumeBackend: string | null = null;
    if (options.volume) {
      const server = await this.prisma.infrastructureServer.findUnique({
        where: { id: reservedServerId },
        select: { diskMb: true, volumeQuotaBackend: true, status: true },
      });
      if (
        !server ||
        server.status !== 'ONLINE' ||
        (server.volumeQuotaBackend !== 'xfs-project' &&
          server.volumeQuotaBackend !== 'loopback-ext4')
      ) {
        await this.releaseCapacity(reservedServerId, dto.cpuMillicores, dto.memoryMb);
        throw new AppException(
          ErrorCodes.QUOTA_UNSUPPORTED,
          'The selected server has no verified storage quota backend',
          409,
        );
      }
      const reserved = await this.prisma.infrastructureServer.updateMany({
        where: {
          id: reservedServerId,
          status: 'ONLINE',
          volumeQuotaBackend: { in: ['xfs-project', 'loopback-ext4'] },
          reservedDiskMb: { lte: server.diskMb - options.volume.sizeMb },
        },
        data: { reservedDiskMb: { increment: options.volume.sizeMb } },
      });
      if (reserved.count !== 1) {
        await this.releaseCapacity(reservedServerId, dto.cpuMillicores, dto.memoryMb);
        throw new AppException(
          ErrorCodes.NO_CAPACITY,
          'Server has insufficient disk capacity for the volume',
          409,
        );
      }
      reservedDiskMb = options.volume.sizeMb;
      volumeBackend = server.volumeQuotaBackend;
    }

    try {
      const slug = await this.uniqueSlug(environmentId, dto.name);
      const result = await this.prisma.$transaction(async (tx) => {
        const service = await tx.service.create({
          data: {
            workspaceId: actor.workspaceId,
            projectId,
            environmentId,
            serverId: reservedServerId,
            name: dto.name,
            slug,
            kind,
            ownership: 'DEDICATED',
            runtimeStatus: 'PROVISIONING',
            image: dto.image,
            cpuMillicores: dto.cpuMillicores,
            memoryMb: dto.memoryMb,
            internalPort: dto.internalPort ?? null,
            runAsUser: dto.runAsUser ?? null,
            command: options.command ?? null,
            healthPath: dto.healthPath ?? null,
            templateId: options.templateId ?? null,
          },
        });

        for (const entry of options.env ?? []) {
          await tx.environmentVariable.create({
            data: {
              workspaceId: actor.workspaceId,
              scope: 'SERVICE',
              scopeId: service.id,
              key: entry.key,
              valueEncrypted: this.encryption.encrypt(entry.value),
              type: entry.secret ? 'SECRET' : 'PLAIN',
              isProtected: entry.secret,
              updatedById: actor.userId,
            },
          });
        }

        let volume: { id: string } | null = null;
        if (options.volume) {
          volume = await tx.volume.create({
            data: {
              workspaceId: actor.workspaceId,
              serviceId: service.id,
              serverId: reservedServerId,
              name: `data-${service.id.slice(-8)}`,
              sizeMb: options.volume.sizeMb,
              mountPath: options.volume.mountPath,
              status: 'CREATING',
              quotaBackend: volumeBackend,
            },
            select: { id: true },
          });
          await tx.operation.create({
            data: {
              workspaceId: actor.workspaceId,
              serverId: reservedServerId,
              actorUserId: actor.userId,
              type: 'CREATE_VOLUME',
              status: 'PENDING',
              targetType: 'volume',
              targetId: volume.id,
              idempotencyKey: `create-volume:${volume.id}`,
              correlationId: randomToken(12),
              payload: {
                volumeId: volume.id,
                workspaceId: actor.workspaceId,
                serviceId: service.id,
                sizeMb: options.volume.sizeMb,
                mountPath: options.volume.mountPath,
                runAsUser: dto.runAsUser ?? '',
                bootstrapServiceId: service.id,
              } satisfies Prisma.InputJsonValue,
            },
          });
        }

        const containerName = `abarhost-svc-${service.id}`;
        const updated = await tx.service.update({
          where: { id: service.id },
          data: { containerName },
          select: serviceSelect,
        });
        const operation = await tx.operation.create({
          data: {
            workspaceId: actor.workspaceId,
            serverId: reservedServerId,
            actorUserId: actor.userId,
            type: 'CREATE_SERVICE',
            status: 'PENDING',
            targetType: 'service',
            targetId: service.id,
            idempotencyKey: `create-service:${service.id}`,
            correlationId: randomToken(12),
            payload: {
              serviceId: service.id,
              workspaceId: actor.workspaceId,
              projectId,
              environmentId,
              containerName,
              image: dto.image,
              cpuMillicores: dto.cpuMillicores,
              memoryMb: dto.memoryMb,
              internalPort: dto.internalPort ?? 0,
              ...(volume ? { requiresVolumeId: volume.id } : {}),
            } satisfies Prisma.InputJsonValue,
          },
          select: { id: true, status: true, type: true, createdAt: true },
        });
        return { service: updated, operation, volume };
      });

      await this.audit.record({
        workspaceId: actor.workspaceId,
        actorUserId: actor.userId,
        action: 'service.created',
        targetType: 'service',
        targetId: result.service.id,
        metadata: {
          name: result.service.name,
          image: dto.image,
          serverId: reservedServerId,
          operationId: result.operation.id,
          templateId: options.templateId ?? null,
          volumeId: result.volume?.id ?? null,
          credentialKeys: (options.env ?? [])
            .filter((entry) => entry.secret)
            .map((entry) => entry.key),
        },
      });
      return {
        ...mapService(result.service),
        operationId: result.operation.id,
        ...(result.volume ? { volumeId: result.volume.id } : {}),
        ...((options.env ?? []).some((entry) => entry.secret)
          ? {
              credentials: (options.env ?? [])
                .filter((entry) => entry.secret)
                .map((entry) => ({ key: entry.key, value: entry.value })),
            }
          : {}),
      };
    } catch (error) {
      await this.releaseCapacity(reservedServerId, dto.cpuMillicores, dto.memoryMb);
      if (reservedDiskMb > 0) {
        await this.prisma.infrastructureServer
          .update({
            where: { id: reservedServerId },
            data: { reservedDiskMb: { decrement: reservedDiskMb } },
          })
          .catch(() => undefined);
      }
      throw error;
    }
  }

  async createFromTemplate(
    actor: Actor,
    projectId: string,
    environmentId: string,
    dto: CreateFromTemplateDto,
  ) {
    const resolved = await this.templates.resolve(dto.templateKey, dto.version);
    const image = resolved.version.image;
    const cpuMillicores = dto.cpuMillicores ?? resolved.template.defaultCpuMillicores;
    const memoryMb = dto.memoryMb ?? resolved.template.defaultMemoryMb;

    const env: ProvisionEnv[] = [];
    if (resolved.schema.env && typeof resolved.schema.env === 'object') {
      for (const [key, value] of Object.entries(resolved.schema.env as Record<string, unknown>)) {
        if (typeof value === 'string' || typeof value === 'number') {
          env.push({ key, value: String(value), secret: false });
        }
      }
    }
    const secretKeys = Array.isArray(resolved.schema.secret)
      ? resolved.schema.secret.filter((value): value is string => typeof value === 'string')
      : [];
    for (const key of secretKeys) {
      if (!env.some((entry) => entry.key === key)) {
        env.push({ key, value: randomToken(24), secret: true });
      }
    }

    const volumeConfig =
      resolved.schema.volume && typeof resolved.schema.volume === 'object'
        ? (resolved.schema.volume as Record<string, unknown>)
        : null;
    const volume =
      volumeConfig && typeof volumeConfig.mountPath === 'string'
        ? {
            mountPath: volumeConfig.mountPath,
            sizeMb:
              typeof volumeConfig.sizeMb === 'number'
                ? volumeConfig.sizeMb
                : resolved.template.defaultStorageMb || 1024,
          }
        : null;

    const created = await this.create(
      actor,
      projectId,
      environmentId,
      {
        name: dto.name,
        kind: resolved.category,
        image,
        cpuMillicores,
        memoryMb,
        internalPort: resolved.version.port ?? resolved.template.defaultPort ?? undefined,
        runAsUser:
          typeof resolved.schema.runAsUser === 'string' ? resolved.schema.runAsUser : undefined,
      },
      {
        templateId: resolved.template.id,
        command: typeof resolved.schema.command === 'string' ? resolved.schema.command : null,
        env,
        volume,
      },
    );
    return {
      ...created,
      templateKey: resolved.template.key,
      templateVersion: resolved.version.version,
      licensing:
        resolved.template.name === 'SQL Server'
          ? 'SQL Server production licensing required'
          : undefined,
    };
  }

  async connectionInfo(workspaceId: string, projectId: string, serviceId: string) {
    const service = await this.prisma.service.findFirst({
      where: { id: serviceId, workspaceId, projectId, deletedAt: null },
      select: { kind: true, containerName: true, internalPort: true },
    });
    if (!service) throw new AppException(ErrorCodes.SERVICE_NOT_FOUND, 'Service not found', 404);
    const { env } = await this.variables.resolveForService(serviceId);
    const host = service.containerName ?? '';
    const port = service.internalPort ?? 0;
    if (env.POSTGRES_PASSWORD) {
      const username = env.POSTGRES_USER ?? 'postgres';
      const database = env.POSTGRES_DB ?? 'postgres';
      return {
        kind: 'postgresql',
        host,
        port: port || 5432,
        database,
        username,
        passwordEnv: 'POSTGRES_PASSWORD',
        connectionString: `postgresql://${username}:\${POSTGRES_PASSWORD}@${host}:${port || 5432}/${database}`,
        note: 'Inject POSTGRES_PASSWORD through a reference variable; the password is never returned by this API.',
      };
    }
    if (env.MINIO_ROOT_PASSWORD) {
      return {
        kind: 's3',
        host,
        port: port || 9000,
        accessKeyEnv: 'MINIO_ROOT_USER',
        secretKeyEnv: 'MINIO_ROOT_PASSWORD',
        endpoint: `http://${host}:${port || 9000}`,
        note: 'Use the referenced root credentials; secrets are never returned by this API.',
      };
    }
    return {
      kind: service.kind,
      host,
      port,
      envKeys: Object.keys(env).sort(),
      note: 'No managed database connection profile is available for this service.',
    };
  }

  async applyConfig(actor: Actor, projectId: string, serviceId: string) {
    const service = await this.prisma.service.findFirst({
      where: { id: serviceId, workspaceId: actor.workspaceId, projectId, deletedAt: null },
      select: { id: true, containerName: true, containerId: true, serverId: true },
    });
    if (!service) throw new AppException(ErrorCodes.SERVICE_NOT_FOUND, 'Service not found', 404);
    const active = await this.prisma.operation.findFirst({
      where: {
        targetType: 'service',
        targetId: serviceId,
        status: { in: ['PENDING', 'RUNNING'] },
      },
      select: { id: true },
    });
    if (active) {
      throw new AppException(
        ErrorCodes.OPERATION_IN_PROGRESS,
        'Another operation is already running for this service',
        409,
      );
    }
    const operation = await this.prisma.operation.create({
      data: {
        workspaceId: actor.workspaceId,
        serverId: service.serverId,
        actorUserId: actor.userId,
        type: 'APPLY_CONFIG',
        status: 'PENDING',
        targetType: 'service',
        targetId: service.id,
        idempotencyKey: `apply-config:${service.id}:${randomToken(12)}`,
        correlationId: randomToken(12),
        payload: {
          serviceId: service.id,
          containerId: service.containerId ?? '',
          containerName: service.containerName ?? '',
        } satisfies Prisma.InputJsonValue,
      },
      select: { id: true, status: true, type: true, createdAt: true },
    });
    await this.audit.record({
      workspaceId: actor.workspaceId,
      actorUserId: actor.userId,
      action: 'service.config_apply_requested',
      targetType: 'service',
      targetId: service.id,
      metadata: { operationId: operation.id },
    });
    return operation;
  }

  async act(
    actor: Actor,
    projectId: string,
    serviceId: string,
    action: 'start' | 'stop' | 'restart' | 'delete',
  ) {
    const service = await this.prisma.service.findFirst({
      where: { id: serviceId, workspaceId: actor.workspaceId, projectId, deletedAt: null },
      select: { ...serviceSelect, _count: { select: { volumes: true } } },
    });
    if (!service) throw new AppException(ErrorCodes.SERVICE_NOT_FOUND, 'Service not found', 404);
    if (action === 'delete' && service._count.volumes > 0) {
      throw new AppException(
        ErrorCodes.SERVICE_HAS_VOLUMES,
        'Detach or delete persistent volumes before deleting this service',
        409,
      );
    }

    const typeByAction: Record<typeof action, OperationType> = {
      start: 'START_SERVICE',
      stop: 'STOP_SERVICE',
      restart: 'RESTART_SERVICE',
      delete: 'DELETE_SERVICE',
    };
    const type = typeByAction[action];

    const active = await this.prisma.operation.findFirst({
      where: {
        targetType: 'service',
        targetId: serviceId,
        status: { in: ['PENDING', 'RUNNING'] },
      },
      select: { id: true, type: true, status: true },
    });
    if (active) {
      throw new AppException(
        ErrorCodes.OPERATION_IN_PROGRESS,
        'Another operation is already running for this service',
        409,
      );
    }

    const operation = await this.prisma.operation.create({
      data: {
        workspaceId: actor.workspaceId,
        serverId: service.serverId,
        actorUserId: actor.userId,
        type,
        status: 'PENDING',
        targetType: 'service',
        targetId: service.id,
        idempotencyKey: `service:${type}:${service.id}:${randomToken(12)}`,
        correlationId: randomToken(12),
        payload: {
          serviceId: service.id,
          containerId: service.containerId ?? '',
          containerName: service.containerName ?? '',
        } satisfies Prisma.InputJsonValue,
      },
      select: { id: true, status: true, type: true, createdAt: true },
    });

    await this.audit.record({
      workspaceId: actor.workspaceId,
      actorUserId: actor.userId,
      action: `service.${action}_requested`,
      targetType: 'service',
      targetId: service.id,
      metadata: { operationId: operation.id },
    });
    return operation;
  }

  private async requireProject(workspaceId: string, projectId: string) {
    const project = await this.prisma.project.findFirst({
      where: { id: projectId, workspaceId },
      select: { id: true },
    });
    if (!project) throw new AppException(ErrorCodes.PROJECT_NOT_FOUND, 'Project not found', 404);
    return project;
  }

  private async requireEnvironment(workspaceId: string, projectId: string, environmentId: string) {
    await this.requireProject(workspaceId, projectId);
    const environment = await this.prisma.environment.findFirst({
      where: { id: environmentId, projectId },
      select: { id: true },
    });
    if (!environment) {
      throw new AppException(ErrorCodes.ENVIRONMENT_NOT_FOUND, 'Environment not found', 404);
    }
    return environment;
  }

  private async uniqueSlug(environmentId: string, name: string): Promise<string> {
    const base = slugify(name, 'service');
    let slug = base;
    for (let attempt = 0; attempt < 6; attempt += 1) {
      const existing = await this.prisma.service.findUnique({
        where: { environmentId_slug: { environmentId, slug } },
        select: { id: true },
      });
      if (!existing) return slug;
      slug = randomSlug(base);
    }
    return `service-${randomToken(6)
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '')}`;
  }

  private async releaseCapacity(serverId: string, cpuMillicores: number, memoryMb: number) {
    await this.prisma.infrastructureServer
      .update({
        where: { id: serverId },
        data: {
          reservedCpuMillicores: { decrement: cpuMillicores },
          reservedMemoryMb: { decrement: memoryMb },
        },
      })
      .catch(() => undefined);
  }
}

export { ServiceKind, serviceSelect, mapService };
