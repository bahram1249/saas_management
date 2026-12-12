import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.module';
import { AuditService } from '../audit/audit.service';
import { AppException, ErrorCodes } from '../common/app-exception';
import { randomToken, sha256 } from '../common/security';
import type { CreateServerDto, UpdateServerDto } from './infrastructure.dto';

interface Actor {
  userId: string;
}

const serverSelect = {
  id: true,
  name: true,
  hostname: true,
  status: true,
  roles: true,
  labels: true,
  cpuMillicores: true,
  memoryMb: true,
  diskMb: true,
  reservedCpuMillicores: true,
  reservedMemoryMb: true,
  arch: true,
  os: true,
  agentVersion: true,
  lastHeartbeatAt: true,
  maintenanceMode: true,
  createdAt: true,
  agent: {
    select: { id: true, version: true, lastSeenAt: true, revokedAt: true, createdAt: true },
  },
  _count: { select: { services: { where: { deletedAt: null } }, volumes: true } },
} satisfies Prisma.InfrastructureServerSelect;

type ServerRow = Prisma.InfrastructureServerGetPayload<{ select: typeof serverSelect }>;

function mapServer(server: ServerRow) {
  const { _count, ...rest } = server;
  return { ...rest, serviceCount: _count.services, volumeCount: _count.volumes };
}

@Injectable()
export class InfrastructureService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list() {
    const servers = await this.prisma.infrastructureServer.findMany({
      orderBy: { createdAt: 'asc' },
      select: serverSelect,
    });
    return { items: servers.map(mapServer) };
  }

  async detail(serverId: string) {
    const server = await this.prisma.infrastructureServer.findUnique({
      where: { id: serverId },
      select: serverSelect,
    });
    if (!server) throw new AppException(ErrorCodes.SERVER_NOT_FOUND, 'Server not found', 404);
    return mapServer(server);
  }

  async create(actor: Actor, dto: CreateServerDto) {
    const existing = await this.prisma.infrastructureServer.findUnique({
      where: { hostname: dto.hostname },
      select: { id: true },
    });
    if (existing) {
      throw new AppException(
        ErrorCodes.SERVER_HOSTNAME_TAKEN,
        'Server hostname is already registered',
        409,
      );
    }
    const server = await this.prisma.infrastructureServer.create({
      data: {
        name: dto.name,
        hostname: dto.hostname,
        cpuMillicores: dto.cpuCores * 1000,
        memoryMb: dto.memoryMb,
        diskMb: dto.diskMb,
        roles: dto.roles.length ? dto.roles : ['APPLICATION'],
        labels: dto.labels ?? [],
        arch: dto.arch ?? 'amd64',
        os: dto.os ?? null,
        status: 'OFFLINE',
      },
      select: serverSelect,
    });
    await this.audit.record({
      actorUserId: actor.userId,
      action: 'server.created',
      targetType: 'infrastructure_server',
      targetId: server.id,
      metadata: { name: server.name, hostname: server.hostname },
    });
    return mapServer(server);
  }

  async update(actor: Actor, serverId: string, dto: UpdateServerDto) {
    await this.requireServer(serverId);
    const server = await this.prisma.infrastructureServer.update({
      where: { id: serverId },
      data: {
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.maintenanceMode !== undefined ? { maintenanceMode: dto.maintenanceMode } : {}),
        ...(dto.roles !== undefined ? { roles: dto.roles } : {}),
        ...(dto.labels !== undefined ? { labels: dto.labels } : {}),
      },
      select: serverSelect,
    });
    await this.audit.record({
      actorUserId: actor.userId,
      action: 'server.updated',
      targetType: 'infrastructure_server',
      targetId: serverId,
      metadata: { maintenanceMode: server.maintenanceMode, roles: server.roles },
    });
    return mapServer(server);
  }

  async remove(actor: Actor, serverId: string) {
    const server = await this.prisma.infrastructureServer.findUnique({
      where: { id: serverId },
      select: {
        id: true,
        name: true,
        _count: { select: { services: { where: { deletedAt: null } }, volumes: true } },
      },
    });
    if (!server) throw new AppException(ErrorCodes.SERVER_NOT_FOUND, 'Server not found', 404);
    if (server._count.services > 0 || server._count.volumes > 0) {
      throw new AppException(
        ErrorCodes.SERVER_HAS_RESOURCES,
        'Move or delete services and volumes before removing this server',
        409,
      );
    }
    await this.prisma.infrastructureServer.delete({ where: { id: serverId } });
    await this.audit.record({
      actorUserId: actor.userId,
      action: 'server.removed',
      targetType: 'infrastructure_server',
      targetId: serverId,
      metadata: { name: server.name },
    });
    return { ok: true };
  }

  async createEnrollmentToken(actor: Actor, serverId: string, ttlMinutes = 60) {
    const server = await this.requireServer(serverId);
    const raw = `agte_${randomToken(32)}`;
    const expiresAt = new Date(Date.now() + Math.min(Math.max(ttlMinutes, 5), 120) * 60 * 1000);
    await this.prisma.$transaction([
      this.prisma.agentEnrollmentToken.updateMany({
        where: { serverId, usedAt: null },
        data: { usedAt: new Date() },
      }),
      this.prisma.agentEnrollmentToken.create({
        data: { serverId, tokenHash: sha256(raw), expiresAt },
      }),
    ]);
    await this.audit.record({
      actorUserId: actor.userId,
      action: 'server.enrollment_token_issued',
      targetType: 'infrastructure_server',
      targetId: serverId,
      metadata: { expiresAt: expiresAt.toISOString() },
    });
    const apiUrl = process.env.API_URL ?? 'http://localhost:4000';
    return {
      token: raw,
      expiresAt,
      installCommand: `abarhost-agent run --control-plane ${apiUrl} --token ${raw}`,
      note: 'The token is shown once. Install the agent binary from the release artifacts and run the command as root.',
      server: { id: server.id, name: server.name, hostname: server.hostname },
    };
  }

  async revokeAgent(actor: Actor, serverId: string) {
    const agent = await this.prisma.serverAgent.findUnique({ where: { serverId } });
    if (!agent) throw new AppException(ErrorCodes.AGENT_NOT_ENROLLED, 'No agent is enrolled', 404);
    await this.prisma.$transaction([
      this.prisma.serverAgent.update({ where: { id: agent.id }, data: { revokedAt: new Date() } }),
      this.prisma.infrastructureServer.update({
        where: { id: serverId },
        data: { status: 'OFFLINE', lastHeartbeatAt: new Date() },
      }),
    ]);
    await this.audit.record({
      actorUserId: actor.userId,
      action: 'agent.revoked',
      targetType: 'infrastructure_server',
      targetId: serverId,
      ipHash: null,
    });
    return { ok: true };
  }

  async probe(actor: Actor, serverId: string) {
    const server = await this.prisma.infrastructureServer.findUnique({
      where: { id: serverId },
      select: { id: true, status: true, agent: { select: { id: true, revokedAt: true } } },
    });
    if (!server) throw new AppException(ErrorCodes.SERVER_NOT_FOUND, 'Server not found', 404);
    if (!server.agent || server.agent.revokedAt || server.status !== 'ONLINE') {
      throw new AppException(
        ErrorCodes.SERVER_OFFLINE,
        'Server is not online with an active agent',
        409,
      );
    }
    const operation = await this.prisma.operation.create({
      data: {
        serverId,
        actorUserId: actor.userId,
        type: 'AGENT_PROBE',
        status: 'PENDING',
        targetType: 'infrastructure_server',
        targetId: serverId,
        idempotencyKey: `probe:${serverId}:${randomToken(12)}`,
        payload: { requestedAt: new Date().toISOString() },
        correlationId: randomToken(12),
      },
      select: { id: true, status: true, type: true, createdAt: true },
    });
    await this.audit.record({
      actorUserId: actor.userId,
      action: 'server.probe_requested',
      targetType: 'operation',
      targetId: operation.id,
      metadata: { serverId },
    });
    return operation;
  }

  async operations(serverId?: string) {
    const items = await this.prisma.operation.findMany({
      where: serverId ? { serverId } : {},
      orderBy: { createdAt: 'desc' },
      take: 50,
      select: {
        id: true,
        type: true,
        status: true,
        progress: true,
        attempts: true,
        errorCode: true,
        errorMessage: true,
        createdAt: true,
        startedAt: true,
        finishedAt: true,
        server: { select: { id: true, name: true } },
      },
    });
    return { items };
  }

  private async requireServer(serverId: string) {
    const server = await this.prisma.infrastructureServer.findUnique({
      where: { id: serverId },
      select: { id: true, name: true, hostname: true },
    });
    if (!server) throw new AppException(ErrorCodes.SERVER_NOT_FOUND, 'Server not found', 404);
    return server;
  }
}

export { mapServer, serverSelect };
