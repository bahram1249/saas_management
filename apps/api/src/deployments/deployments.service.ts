import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash } from 'node:crypto';
import { access, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import * as tar from 'tar';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.module';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { RoutingService } from '../routing/routing.service';
import { AppException, ErrorCodes } from '../common/app-exception';
import { randomToken } from '../common/security';
import type { CreateDeploymentDto } from './deployments.dto';

interface Actor {
  userId: string;
  workspaceId: string;
}

const MAX_ARCHIVE_BYTES = 8 * 1024 * 1024;
const MAX_UNCOMPRESSED_BYTES = 64 * 1024 * 1024;
const MAX_ENTRIES = 2000;

@Injectable()
export class DeploymentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly routing: RoutingService,
    private readonly config: ConfigService,
  ) {}

  private storageDir(): string {
    return resolve(
      this.config.get<string>('DEPLOYMENT_STORAGE_DIR') ??
        join(process.cwd(), '..', '..', '.local', 'deployments'),
    );
  }

  async list(workspaceId: string, projectId: string, serviceId: string) {
    const service = await this.prisma.service.findFirst({
      where: { id: serviceId, workspaceId, projectId, deletedAt: null },
      select: { id: true },
    });
    if (!service) throw new AppException(ErrorCodes.SERVICE_NOT_FOUND, 'Service not found', 404);
    const items = await this.prisma.deployment.findMany({
      where: { workspaceId, serviceId },
      orderBy: { createdAt: 'desc' },
      take: 50,
      select: {
        id: true,
        version: true,
        status: true,
        source: true,
        imageDigest: true,
        buildLog: true,
        errorCode: true,
        errorMessage: true,
        createdAt: true,
        startedAt: true,
        finishedAt: true,
        artifact: {
          select: { imageRef: true, imageDigest: true, contentHash: true, sizeBytes: true },
        },
      },
    });
    return {
      items: items.map((item) => ({
        ...item,
        artifact: item.artifact
          ? { ...item.artifact, sizeBytes: item.artifact.sizeBytes?.toString() ?? null }
          : null,
      })),
    };
  }

  async detail(workspaceId: string, projectId: string, serviceId: string, deploymentId: string) {
    const deployment = await this.prisma.deployment.findFirst({
      where: { id: deploymentId, workspaceId, serviceId, service: { projectId } },
      select: {
        id: true,
        version: true,
        status: true,
        source: true,
        imageDigest: true,
        buildLog: true,
        errorCode: true,
        errorMessage: true,
        createdAt: true,
        startedAt: true,
        finishedAt: true,
        artifact: {
          select: { imageRef: true, imageDigest: true, contentHash: true, sizeBytes: true },
        },
      },
    });
    if (!deployment) {
      throw new AppException(ErrorCodes.DEPLOYMENT_NOT_FOUND, 'Deployment not found', 404);
    }
    return {
      ...deployment,
      artifact: deployment.artifact
        ? { ...deployment.artifact, sizeBytes: deployment.artifact.sizeBytes?.toString() ?? null }
        : null,
    };
  }

  async create(actor: Actor, projectId: string, serviceId: string, dto: CreateDeploymentDto) {
    const service = await this.prisma.service.findFirst({
      where: { id: serviceId, workspaceId: actor.workspaceId, projectId, deletedAt: null },
      select: { id: true, name: true, serverId: true, kind: true },
    });
    if (!service) throw new AppException(ErrorCodes.SERVICE_NOT_FOUND, 'Service not found', 404);
    if (!service.serverId) {
      throw new AppException(ErrorCodes.SERVER_OFFLINE, 'Service has no online server', 409);
    }
    const active = await this.prisma.deployment.findFirst({
      where: {
        serviceId,
        status: { in: ['QUEUED', 'UPLOADING', 'BUILDING', 'STARTING', 'VERIFYING'] },
      },
      select: { id: true },
    });
    if (active) {
      throw new AppException(
        ErrorCodes.DEPLOYMENT_IN_PROGRESS,
        'A deployment is already running for this service',
        409,
      );
    }

    let archive: Buffer;
    try {
      archive = Buffer.from(dto.sourceBase64, 'base64');
    } catch {
      throw new AppException(ErrorCodes.VALIDATION_FAILED, 'Source must be base64 tar.gz', 400);
    }
    if (archive.length < 20 || archive.length > MAX_ARCHIVE_BYTES) {
      throw new AppException(
        ErrorCodes.DEPLOYMENT_SOURCE_TOO_LARGE,
        'Source archive must be between 20 bytes and 8 MiB',
        400,
      );
    }
    if (archive[0] !== 0x1f || archive[1] !== 0x8b) {
      throw new AppException(ErrorCodes.VALIDATION_FAILED, 'Source must be a gzip archive', 400);
    }

    const storage = this.storageDir();
    await mkdir(storage, { recursive: true });
    const archiveKey = `${randomToken(18)}.tar.gz`;
    const archivePath = join(storage, archiveKey);
    await writeFile(archivePath, archive);
    let buildStrategy: 'DOCKERFILE' | 'NODE';
    try {
      await this.validateArchive(archivePath);
      buildStrategy = await this.ensureBuildContext(archivePath);
    } catch (error) {
      await rm(archivePath, { force: true });
      throw error;
    }

    archive = await readFile(archivePath);
    const contentHash = createHash('sha256').update(archive).digest('hex');
    const versionCount = await this.prisma.deployment.count({ where: { serviceId } });
    const imageTag = `abarhost-deploy:${randomToken(12)}`;
    let deploymentId = '';
    try {
      const result = await this.prisma.$transaction(async (tx) => {
        const deployment = await tx.deployment.create({
          data: {
            workspaceId: actor.workspaceId,
            serviceId,
            version: `v${versionCount + 1}`,
            status: 'QUEUED',
            source: 'SOURCE',
            artifactKey: archiveKey,
            contentHash,
            createdById: actor.userId,
          },
          select: { id: true, version: true, status: true, createdAt: true },
        });
        deploymentId = deployment.id;
        await tx.deploymentArtifact.create({
          data: {
            deploymentId: deployment.id,
            contentHash,
            sizeBytes: BigInt(archive.length),
            storageKey: archiveKey,
          },
        });
        const operation = await tx.operation.create({
          data: {
            workspaceId: actor.workspaceId,
            serverId: service.serverId,
            actorUserId: actor.userId,
            type: 'DEPLOY_RELEASE',
            status: 'PENDING',
            targetType: 'deployment',
            targetId: deployment.id,
            idempotencyKey: `deploy:${deployment.id}`,
            correlationId: randomToken(12),
            payload: {
              deploymentId: deployment.id,
              serviceId,
              workspaceId: actor.workspaceId,
              imageTag,
            } satisfies Prisma.InputJsonValue,
          },
          select: { id: true, type: true, status: true, createdAt: true },
        });
        return { deployment, operation };
      });
      await this.audit.record({
        workspaceId: actor.workspaceId,
        actorUserId: actor.userId,
        action: 'deployment.created',
        targetType: 'deployment',
        targetId: result.deployment.id,
        metadata: {
          serviceId,
          version: result.deployment.version,
          sizeBytes: archive.length,
          buildStrategy,
          operationId: result.operation.id,
        },
      });
      return {
        ...result.deployment,
        operationId: result.operation.id,
        imageTag,
        serviceId,
        buildStrategy,
      };
    } catch (error) {
      await rm(archivePath, { force: true });
      throw error;
    }
  }

  private async ensureBuildContext(archivePath: string): Promise<'DOCKERFILE' | 'NODE'> {
    let hasDockerfile = false;
    let hasPackageJson = false;
    await tar.t({
      file: archivePath,
      onentry: (entry) => {
        const name = entry.path.replaceAll('\\', '/').replace(/^\.\//, '');
        if (name === 'Dockerfile') hasDockerfile = true;
        if (name === 'package.json') hasPackageJson = true;
      },
    });
    if (hasDockerfile) return 'DOCKERFILE';
    if (!hasPackageJson) {
      throw new AppException(
        ErrorCodes.DEPLOYMENT_SOURCE_UNSAFE,
        'Source archive must contain a Dockerfile or a Node package.json',
        400,
      );
    }

    const directory = await mkdtemp(join(tmpdir(), 'abarhost-build-'));
    try {
      await tar.x({ file: archivePath, cwd: directory });
      let manifest: { scripts?: Record<string, string> } = {};
      try {
        manifest = JSON.parse(await readFile(join(directory, 'package.json'), 'utf8'));
      } catch {
        throw new AppException(
          ErrorCodes.VALIDATION_FAILED,
          'package.json could not be parsed',
          400,
        );
      }
      const has = async (name: string) =>
        access(join(directory, name))
          .then(() => true)
          .catch(() => false);
      const manager = (await has('pnpm-lock.yaml'))
        ? 'pnpm'
        : (await has('yarn.lock'))
          ? 'yarn'
          : 'npm';
      const install =
        manager === 'pnpm'
          ? (await has('pnpm-lock.yaml'))
            ? 'corepack enable && pnpm install --frozen-lockfile'
            : 'corepack enable && pnpm install'
          : manager === 'yarn'
            ? (await has('yarn.lock'))
              ? 'corepack enable && yarn install --frozen-lockfile'
              : 'corepack enable && yarn install'
            : (await has('package-lock.json'))
              ? 'npm ci'
              : 'npm install';
      const build =
        manager === 'pnpm' ? 'pnpm run build' : manager === 'yarn' ? 'yarn build' : 'npm run build';
      const image = this.config.get<string>('DEPLOY_NODE_IMAGE') ?? 'node:22-alpine';
      const dockerfile = [
        `FROM ${image} AS build`,
        'WORKDIR /app',
        'ENV CI=true',
        'COPY . .',
        `RUN ${install}`,
        `RUN if node -e "const p=require('./package.json');process.exit(p.scripts&&p.scripts.build?0:1)"; then ${build}; fi`,
        `FROM ${image} AS runtime`,
        'WORKDIR /app',
        'ENV NODE_ENV=production',
        'COPY --from=build /app ./',
        'EXPOSE 3000',
        'CMD ["sh","-c","if [ -f dist/main.js ]; then exec node dist/main.js; elif [ -f .next/standalone/server.js ]; then exec node .next/standalone/server.js; else exec npm start; fi"]',
        '',
      ].join('\n');
      await writeFile(join(directory, 'Dockerfile'), dockerfile, 'utf8');
      await tar.c({ gzip: true, file: archivePath, cwd: directory, portable: true }, ['.']);
      return 'NODE';
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  }

  private async validateArchive(archivePath: string): Promise<void> {
    let entries = 0;
    let uncompressed = 0;
    try {
      await tar.t({
        file: archivePath,
        onentry: (entry) => {
          entries += 1;
          const name = entry.path.replaceAll('\\', '/');
          if (
            name.startsWith('/') ||
            name.split('/').some((part) => part === '..') ||
            name.includes('\0')
          ) {
            throw new AppException(
              ErrorCodes.DEPLOYMENT_SOURCE_UNSAFE,
              'Source archive contains an unsafe path',
              400,
            );
          }
          uncompressed += Number(entry.size ?? 0);
          if (entries > MAX_ENTRIES || uncompressed > MAX_UNCOMPRESSED_BYTES) {
            throw new AppException(
              ErrorCodes.DEPLOYMENT_SOURCE_TOO_LARGE,
              'Source archive expands beyond the allowed limits',
              400,
            );
          }
        },
      });
    } catch (error) {
      if (error instanceof AppException) throw error;
      throw new AppException(
        ErrorCodes.VALIDATION_FAILED,
        'Source archive could not be read as tar.gz',
        400,
      );
    }
  }

  async sourceForAgent(serverId: string, deploymentId: string): Promise<Buffer> {
    const deployment = await this.prisma.deployment.findFirst({
      where: { id: deploymentId, service: { serverId } },
      select: { artifactKey: true },
    });
    if (!deployment?.artifactKey) {
      throw new AppException(ErrorCodes.DEPLOYMENT_NOT_FOUND, 'Deployment not found', 404);
    }
    try {
      return await readFile(join(this.storageDir(), deployment.artifactKey));
    } catch {
      throw new AppException(
        ErrorCodes.DEPLOYMENT_NOT_FOUND,
        'Deployment source is no longer available',
        404,
      );
    }
  }

  async rollback(actor: Actor, projectId: string, serviceId: string, deploymentId: string) {
    const service = await this.prisma.service.findFirst({
      where: { id: serviceId, workspaceId: actor.workspaceId, projectId, deletedAt: null },
      select: { id: true, serverId: true, currentDeploymentId: true },
    });
    if (!service) throw new AppException(ErrorCodes.SERVICE_NOT_FOUND, 'Service not found', 404);
    const target = await this.prisma.deployment.findFirst({
      where: {
        id: deploymentId,
        workspaceId: actor.workspaceId,
        serviceId,
        status: 'SUCCEEDED',
      },
      select: {
        id: true,
        version: true,
        contentHash: true,
        artifact: { select: { imageRef: true, imageDigest: true, contentHash: true } },
      },
    });
    if (!target?.artifact?.imageRef) {
      throw new AppException(
        ErrorCodes.DEPLOYMENT_NOT_FOUND,
        'A successful deployment with a built image is required',
        404,
      );
    }
    if (service.currentDeploymentId === target.id) {
      throw new AppException(ErrorCodes.CONFLICT, 'This deployment is already active', 409);
    }
    const active = await this.prisma.deployment.findFirst({
      where: {
        serviceId,
        status: { in: ['QUEUED', 'UPLOADING', 'BUILDING', 'STARTING', 'VERIFYING'] },
      },
      select: { id: true },
    });
    if (active) {
      throw new AppException(
        ErrorCodes.DEPLOYMENT_IN_PROGRESS,
        'A deployment is already running for this service',
        409,
      );
    }
    const count = await this.prisma.deployment.count({ where: { serviceId } });
    const created = await this.prisma.$transaction(async (tx) => {
      const deployment = await tx.deployment.create({
        data: {
          workspaceId: actor.workspaceId,
          serviceId,
          version: `v${count + 1}`,
          status: 'VERIFYING',
          source: 'ROLLBACK',
          contentHash: target.contentHash,
          imageDigest: target.artifact?.imageDigest ?? null,
          createdById: actor.userId,
          artifact: {
            create: {
              imageRef: target.artifact!.imageRef,
              imageDigest: target.artifact?.imageDigest,
              contentHash: target.artifact?.contentHash ?? target.contentHash ?? 'rollback',
            },
          },
        },
        select: { id: true, version: true, status: true, createdAt: true },
      });
      await tx.service.update({
        where: { id: serviceId },
        data: { image: target.artifact!.imageRef },
      });
      await tx.operation.create({
        data: {
          workspaceId: actor.workspaceId,
          serverId: service.serverId,
          actorUserId: actor.userId,
          type: 'APPLY_CONFIG',
          status: 'PENDING',
          targetType: 'service',
          targetId: serviceId,
          idempotencyKey: `rollback:${deployment.id}`,
          correlationId: randomToken(12),
          payload: {
            serviceId,
            deploymentId: deployment.id,
            containerId: '',
            containerName: '',
          } satisfies Prisma.InputJsonValue,
        },
      });
      return deployment;
    });
    await this.audit.record({
      workspaceId: actor.workspaceId,
      actorUserId: actor.userId,
      action: 'deployment.rollback_requested',
      targetType: 'deployment',
      targetId: created.id,
      metadata: { serviceId, rolledBackTo: target.id, version: target.version },
    });
    return { ...created, serviceId, rolledBackTo: target.id };
  }

  async markBuildResult(
    deploymentId: string,
    succeeded: boolean,
    result: Record<string, unknown>,
    errorCode?: string,
    errorMessage?: string,
  ) {
    const deployment = await this.prisma.deployment.findUnique({
      where: { id: deploymentId },
      select: { id: true, workspaceId: true, serviceId: true, version: true },
    });
    if (!deployment) return;
    const buildLog = typeof result.buildLog === 'string' ? result.buildLog.slice(0, 100_000) : null;
    if (!succeeded) {
      await this.prisma.deployment.update({
        where: { id: deploymentId },
        data: {
          status: 'FAILED',
          buildLog,
          errorCode: errorCode ?? 'BUILD_FAILED',
          errorMessage: (errorMessage ?? 'Build failed').slice(0, 1000),
          finishedAt: new Date(),
        },
      });
      await this.notifications
        .notify({
          workspaceId: deployment.workspaceId,
          type: 'DEPLOYMENT_FAILED',
          dedupKey: `deployment-failed:${deployment.id}`,
          metadata: { deploymentId, serviceId: deployment.serviceId, version: deployment.version },
        })
        .catch(() => undefined);
      return;
    }

    const imageDigest = typeof result.imageDigest === 'string' ? result.imageDigest : null;
    const imageTag = typeof result.imageTag === 'string' ? result.imageTag : null;
    if (!imageTag) {
      await this.prisma.deployment.update({
        where: { id: deploymentId },
        data: {
          status: 'FAILED',
          buildLog,
          errorCode: 'BUILD_IMAGE_MISSING',
          errorMessage: 'Build did not return an image tag',
          finishedAt: new Date(),
        },
      });
      return;
    }

    const service = await this.prisma.service.findUnique({
      where: { id: deployment.serviceId },
      select: { id: true, serverId: true, image: true },
    });
    await this.prisma.$transaction(async (tx) => {
      await tx.deployment.update({
        where: { id: deploymentId },
        data: {
          status: 'VERIFYING',
          buildLog,
          imageDigest,
          startedAt: new Date(),
          artifact: { update: { imageRef: imageTag, imageDigest } },
        },
      });
      await tx.service.update({
        where: { id: deployment.serviceId },
        data: { image: imageTag, imageDigest },
      });
      await tx.operation.create({
        data: {
          workspaceId: deployment.workspaceId,
          serverId: service?.serverId ?? null,
          type: 'APPLY_CONFIG',
          status: 'PENDING',
          targetType: 'service',
          targetId: deployment.serviceId,
          idempotencyKey: `apply-deployment:${deploymentId}`,
          correlationId: randomToken(12),
          payload: {
            serviceId: deployment.serviceId,
            deploymentId,
            containerId: '',
            containerName: '',
          } satisfies Prisma.InputJsonValue,
        },
      });
    });
  }

  private async requestRouteReconcile(serviceId: string, workspaceId: string): Promise<void> {
    const service = await this.prisma.service.findUnique({
      where: { id: serviceId },
      select: {
        serverId: true,
        publiclyExposed: true,
        domains: { select: { id: true }, take: 1 },
      },
    });
    if (!service?.publiclyExposed || service.domains.length === 0) return;
    await this.routing.requestReconcile(service.serverId, workspaceId).catch(() => undefined);
  }

  async markApplyResult(deploymentId: string, succeeded: boolean, errorMessage?: string) {
    const deployment = await this.prisma.deployment.findUnique({
      where: { id: deploymentId },
      select: { id: true, serviceId: true, workspaceId: true, version: true },
    });
    if (!deployment) return;
    if (succeeded) {
      await this.prisma.$transaction([
        this.prisma.deployment.update({
          where: { id: deploymentId },
          data: { status: 'SUCCEEDED', finishedAt: new Date(), errorMessage: null },
        }),
        this.prisma.service.update({
          where: { id: deployment.serviceId },
          data: { currentDeploymentId: deploymentId, runtimeStatus: 'RUNNING', lastError: null },
        }),
      ]);
      await this.requestRouteReconcile(deployment.serviceId, deployment.workspaceId);
      await this.notifications
        .notify({
          workspaceId: deployment.workspaceId,
          type: 'DEPLOYMENT_SUCCEEDED',
          dedupKey: `deployment-succeeded:${deployment.id}`,
          metadata: { deploymentId, serviceId: deployment.serviceId, version: deployment.version },
        })
        .catch(() => undefined);
      return;
    }
    await this.prisma.deployment.update({
      where: { id: deploymentId },
      data: {
        status: 'FAILED',
        errorCode: 'CONTAINER_START_FAILED',
        errorMessage: (errorMessage ?? 'Container start failed').slice(0, 1000),
        finishedAt: new Date(),
      },
    });
    const previous = await this.prisma.deployment.findFirst({
      where: {
        serviceId: deployment.serviceId,
        id: { not: deploymentId },
        status: 'SUCCEEDED',
        artifact: { is: { imageRef: { not: null } } },
      },
      orderBy: { finishedAt: 'desc' },
      select: { id: true, artifact: { select: { imageRef: true, imageDigest: true } } },
    });
    if (!previous?.artifact?.imageRef) return;
    const service = await this.prisma.service.findUnique({
      where: { id: deployment.serviceId },
      select: { serverId: true },
    });
    await this.prisma.$transaction(async (tx) => {
      await tx.service.update({
        where: { id: deployment.serviceId },
        data: {
          image: previous.artifact!.imageRef,
          imageDigest: previous.artifact?.imageDigest ?? null,
          currentDeploymentId: previous.id,
          runtimeStatus: 'UNHEALTHY',
        },
      });
      await tx.operation.create({
        data: {
          workspaceId: deployment.workspaceId,
          serverId: service?.serverId ?? null,
          type: 'APPLY_CONFIG',
          status: 'PENDING',
          targetType: 'service',
          targetId: deployment.serviceId,
          idempotencyKey: `rollback-after-failure:${deploymentId}`,
          correlationId: randomToken(12),
          payload: {
            serviceId: deployment.serviceId,
            containerId: '',
            containerName: '',
            reason: 'HEALTH_CHECK_ROLLBACK',
          } satisfies Prisma.InputJsonValue,
        },
      });
    });
    await this.notifications
      .notify({
        workspaceId: deployment.workspaceId,
        type: 'DEPLOYMENT_FAILED',
        dedupKey: `deployment-rollback:${deploymentId}`,
        metadata: {
          deploymentId,
          serviceId: deployment.serviceId,
          version: deployment.version,
          restoredDeploymentId: previous.id,
        },
      })
      .catch(() => undefined);
  }
}
