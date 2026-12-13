import { Injectable, Logger } from '@nestjs/common';
import { OperationType, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.module';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { LokiService } from './loki.service';
import { AppException, ErrorCodes } from '../common/app-exception';
import { randomToken, sha256 } from '../common/security';

interface Actor {
  userId: string;
  workspaceId: string;
}

const WAIT_MS = 12_000;
const POLL_MS = 200;

@Injectable()
export class ObservabilityService {
  private readonly logger = new Logger(ObservabilityService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly loki: LokiService,
  ) {}

  private async requireService(workspaceId: string, projectId: string, serviceId: string) {
    const service = await this.prisma.service.findFirst({
      where: { id: serviceId, workspaceId, projectId, deletedAt: null },
      select: {
        id: true,
        workspaceId: true,
        serverId: true,
        containerId: true,
        containerName: true,
        runtimeStatus: true,
        name: true,
      },
    });
    if (!service) throw new AppException(ErrorCodes.SERVICE_NOT_FOUND, 'Service not found', 404);
    if (!service.serverId) {
      throw new AppException(ErrorCodes.SERVER_OFFLINE, 'Service has no online server', 409);
    }
    return service;
  }

  private async enqueue(
    actor: Actor,
    service: { id: string; serverId: string | null; containerId: string | null },
    type: OperationType,
    extra: Record<string, unknown>,
  ) {
    if (!service.serverId) {
      throw new AppException(ErrorCodes.SERVER_OFFLINE, 'Service has no online server', 409);
    }
    return this.prisma.operation.create({
      data: {
        workspaceId: actor.workspaceId,
        serverId: service.serverId,
        actorUserId: actor.userId,
        type,
        status: 'PENDING',
        targetType: 'service',
        targetId: service.id,
        idempotencyKey: `${type.toLowerCase()}:${service.id}:${randomToken(8)}`,
        correlationId: randomToken(12),
        payload: {
          serviceId: service.id,
          workspaceId: actor.workspaceId,
          containerId: service.containerId ?? '',
          ...extra,
        } satisfies Prisma.InputJsonValue,
      },
      select: { id: true },
    });
  }

  private async waitForOperation(operationId: string) {
    const deadline = Date.now() + WAIT_MS;
    while (Date.now() < deadline) {
      const operation = await this.prisma.operation.findUnique({
        where: { id: operationId },
        select: { status: true, result: true, errorCode: true, errorMessage: true },
      });
      if (operation?.status === 'SUCCEEDED') return operation.result;
      if (operation?.status === 'FAILED' || operation?.status === 'CANCELLED') {
        throw new AppException(
          operation.errorCode ?? ErrorCodes.OPERATION_FAILED,
          operation.errorMessage ?? 'The agent could not complete the request',
          502,
        );
      }
      await new Promise((resolve) => setTimeout(resolve, POLL_MS));
    }
    throw new AppException(
      ErrorCodes.OPERATION_TIMEOUT,
      'The agent did not respond before the log/metric deadline',
      504,
    );
  }

  async fetchLogs(actor: Actor, projectId: string, serviceId: string, tail = 300) {
    const service = await this.requireService(actor.workspaceId, projectId, serviceId);
    if (!service.containerId && !service.containerName) {
      throw new AppException(ErrorCodes.SERVICE_NOT_FOUND, 'Service has no container', 409);
    }
    const operation = await this.enqueue(actor, service, 'FETCH_LOGS', {
      tail: Math.min(Math.max(tail, 1), 1000),
    });
    const result = (await this.waitForOperation(operation.id)) as {
      lines?: Array<{ stream?: string; line?: string; timestamp?: string }>;
    } | null;
    const lines = Array.isArray(result?.lines) ? result.lines.slice(0, 1000) : [];
    if (lines.length > 0) {
      await this.loki.push(actor.workspaceId, serviceId, lines).catch(() => undefined);
      await this.prisma.serviceLog.createMany({
        data: lines
          .filter((line) => typeof line.line === 'string' && line.line.length > 0)
          .map((line) => ({
            workspaceId: actor.workspaceId,
            serviceId,
            stream: line.stream === 'stderr' ? 'STDERR' : 'STDOUT',
            line: (line.line as string).slice(0, 8000),
            loggedAt: line.timestamp ? new Date(line.timestamp) : new Date(),
          })),
      });
    }
    return this.listLogs(actor.workspaceId, projectId, serviceId, undefined, 500);
  }

  async listLogs(
    workspaceId: string,
    projectId: string,
    serviceId: string,
    query?: string,
    limit = 300,
  ) {
    await this.requireService(workspaceId, projectId, serviceId);
    const rows = await this.prisma.serviceLog.findMany({
      where: {
        workspaceId,
        serviceId,
        ...(query ? { line: { contains: query, mode: 'insensitive' } } : {}),
      },
      orderBy: { loggedAt: 'desc' },
      take: Math.min(Math.max(limit, 1), 1000),
      select: { id: true, stream: true, line: true, loggedAt: true },
    });
    return { items: rows.reverse() };
  }

  async queryLoki(workspaceId: string, projectId: string, serviceId: string, query: string) {
    await this.requireService(workspaceId, projectId, serviceId);
    return this.loki.query(serviceId, query);
  }

  async downloadLogs(workspaceId: string, projectId: string, serviceId: string) {
    const { items } = await this.listLogs(workspaceId, projectId, serviceId, undefined, 1000);
    return items
      .map((item) => `${item.loggedAt.toISOString()} [${item.stream}] ${item.line}`)
      .join('\n');
  }

  async fetchMetrics(actor: Actor, projectId: string, serviceId: string) {
    const service = await this.requireService(actor.workspaceId, projectId, serviceId);
    if (!service.containerId && !service.containerName) {
      throw new AppException(ErrorCodes.SERVICE_NOT_FOUND, 'Service has no container', 409);
    }
    const operation = await this.enqueue(actor, service, 'FETCH_METRICS', {});
    const result = (await this.waitForOperation(operation.id)) as {
      metrics?: {
        cpuPercent?: number;
        memoryBytes?: number;
        memoryLimitBytes?: number;
        networkRxBytes?: number;
        networkTxBytes?: number;
        pids?: number;
        sampledAt?: string;
      };
    } | null;
    const metrics = result?.metrics;
    if (!metrics) {
      throw new AppException(ErrorCodes.OPERATION_FAILED, 'No metrics were returned', 502);
    }
    await this.prisma.serviceMetric.create({
      data: {
        workspaceId: actor.workspaceId,
        serviceId,
        cpuPercent: Number(metrics.cpuPercent ?? 0),
        memoryBytes: BigInt(Math.max(0, Math.round(Number(metrics.memoryBytes ?? 0)))),
        memoryLimitBytes: BigInt(Math.max(0, Math.round(Number(metrics.memoryLimitBytes ?? 0)))),
        networkRxBytes: BigInt(Math.max(0, Math.round(Number(metrics.networkRxBytes ?? 0)))),
        networkTxBytes: BigInt(Math.max(0, Math.round(Number(metrics.networkTxBytes ?? 0)))),
        pids: Math.max(0, Math.round(Number(metrics.pids ?? 0))),
        sampledAt: metrics.sampledAt ? new Date(metrics.sampledAt) : new Date(),
      },
    });
    return this.metrics(actor.workspaceId, projectId, serviceId, 60);
  }

  async metrics(workspaceId: string, projectId: string, serviceId: string, minutes = 60) {
    await this.requireService(workspaceId, projectId, serviceId);
    const since = new Date(Date.now() - Math.min(Math.max(minutes, 1), 1440) * 60 * 1000);
    const rows = await this.prisma.serviceMetric.findMany({
      where: { workspaceId, serviceId, sampledAt: { gte: since } },
      orderBy: { sampledAt: 'asc' },
      take: 500,
      select: {
        cpuPercent: true,
        memoryBytes: true,
        memoryLimitBytes: true,
        networkRxBytes: true,
        networkTxBytes: true,
        pids: true,
        sampledAt: true,
      },
    });
    return {
      items: rows.map((row) => ({
        ...row,
        memoryBytes: row.memoryBytes.toString(),
        memoryLimitBytes: row.memoryLimitBytes.toString(),
        networkRxBytes: row.networkRxBytes.toString(),
        networkTxBytes: row.networkTxBytes.toString(),
      })),
    };
  }

  async createTerminalSession(actor: Actor, projectId: string, serviceId: string) {
    const service = await this.requireService(actor.workspaceId, projectId, serviceId);
    if (service.runtimeStatus !== 'RUNNING') {
      throw new AppException(ErrorCodes.CONFLICT, 'Service is not running', 409);
    }
    const token = randomToken(32);
    const session = await this.prisma.terminalSession.create({
      data: {
        workspaceId: actor.workspaceId,
        serviceId,
        userId: actor.userId,
        tokenHash: sha256(token),
        expiresAt: new Date(Date.now() + 15 * 60 * 1000),
      },
      select: { id: true, expiresAt: true },
    });
    await this.audit.record({
      workspaceId: actor.workspaceId,
      actorUserId: actor.userId,
      action: 'terminal.opened',
      targetType: 'service',
      targetId: serviceId,
      metadata: { sessionId: session.id, expiresAt: session.expiresAt },
    });
    return { ...session, token, ttlSeconds: 900 };
  }

  async authorizeTerminal(sessionId: string, token: string) {
    const session = await this.prisma.terminalSession.findUnique({
      where: { id: sessionId },
      select: {
        id: true,
        workspaceId: true,
        serviceId: true,
        userId: true,
        tokenHash: true,
        expiresAt: true,
        closedAt: true,
        service: { select: { serverId: true, containerId: true, name: true } },
      },
    });
    if (
      !session ||
      session.closedAt ||
      session.expiresAt.getTime() <= Date.now() ||
      session.tokenHash !== sha256(token)
    ) {
      throw new AppException(ErrorCodes.UNAUTHENTICATED, 'Terminal session is invalid', 401);
    }
    return session;
  }

  async closeTerminal(sessionId: string, userId?: string) {
    const session = await this.prisma.terminalSession.findUnique({
      where: { id: sessionId },
      select: { id: true, workspaceId: true, serviceId: true, userId: true },
    });
    if (!session) return { ok: true };
    if (userId && session.userId !== userId) {
      throw new AppException(ErrorCodes.UNAUTHENTICATED, 'Terminal session is invalid', 401);
    }
    await this.prisma.terminalSession.update({
      where: { id: sessionId },
      data: { closedAt: new Date() },
    });
    await this.audit.record({
      workspaceId: session.workspaceId,
      actorUserId: session.userId,
      action: 'terminal.closed',
      targetType: 'service',
      targetId: session.serviceId,
      metadata: { sessionId },
    });
    return { ok: true };
  }

  async executeTerminalCommand(
    session: {
      id: string;
      workspaceId: string;
      serviceId: string;
      userId: string;
      service: { serverId: string | null; containerId: string | null };
    },
    command: string,
  ) {
    if (!command || command.length > 2000) {
      throw new AppException(ErrorCodes.COMMAND_INVALID, 'Command is too long', 400);
    }
    if (!session.service.serverId) {
      throw new AppException(ErrorCodes.SERVER_OFFLINE, 'Service has no online server', 409);
    }
    const operation = await this.prisma.operation.create({
      data: {
        workspaceId: session.workspaceId,
        serverId: session.service.serverId,
        actorUserId: session.userId,
        type: 'EXEC_COMMAND',
        status: 'PENDING',
        targetType: 'service',
        targetId: session.serviceId,
        idempotencyKey: `exec:${session.id}:${randomToken(10)}`,
        correlationId: randomToken(12),
        payload: {
          serviceId: session.serviceId,
          workspaceId: session.workspaceId,
          containerId: session.service.containerId ?? '',
          command,
          sessionId: session.id,
        } satisfies Prisma.InputJsonValue,
      },
      select: { id: true },
    });
    const result = (await this.waitForOperation(operation.id)) as {
      output?: string;
      exitCode?: number;
    } | null;
    await this.prisma.terminalSession.update({
      where: { id: session.id },
      data: { lastCommandAt: new Date() },
    });
    return {
      output: typeof result?.output === 'string' ? result.output.slice(0, 200_000) : '',
      exitCode: typeof result?.exitCode === 'number' ? result.exitCode : 0,
    };
  }

  async listAlerts(workspaceId: string) {
    return {
      items: await this.prisma.alertRule.findMany({
        where: { workspaceId },
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          serviceId: true,
          name: true,
          metric: true,
          comparator: true,
          threshold: true,
          windowMinutes: true,
          enabled: true,
          createdAt: true,
        },
      }),
    };
  }

  async createAlert(
    actor: Actor,
    input: {
      name: string;
      serviceId?: string;
      metric: 'CPU_PERCENT' | 'MEMORY_PERCENT';
      comparator: 'ABOVE' | 'BELOW';
      threshold: number;
      windowMinutes: number;
    },
  ) {
    if (input.serviceId) {
      const service = await this.prisma.service.findFirst({
        where: { id: input.serviceId, workspaceId: actor.workspaceId, deletedAt: null },
        select: { id: true },
      });
      if (!service) {
        throw new AppException(ErrorCodes.SERVICE_NOT_FOUND, 'Service not found', 404);
      }
    }
    const rule = await this.prisma.alertRule.create({
      data: {
        workspaceId: actor.workspaceId,
        serviceId: input.serviceId ?? null,
        name: input.name,
        metric: input.metric,
        comparator: input.comparator,
        threshold: input.threshold,
        windowMinutes: input.windowMinutes,
        createdById: actor.userId,
      },
      select: {
        id: true,
        serviceId: true,
        name: true,
        metric: true,
        comparator: true,
        threshold: true,
        windowMinutes: true,
        enabled: true,
      },
    });
    await this.audit.record({
      workspaceId: actor.workspaceId,
      actorUserId: actor.userId,
      action: 'alert.created',
      targetType: 'alert',
      targetId: rule.id,
      metadata: { ...rule },
    });
    return rule;
  }

  async removeAlert(actor: Actor, alertId: string) {
    const deleted = await this.prisma.alertRule.deleteMany({
      where: { id: alertId, workspaceId: actor.workspaceId },
    });
    if (deleted.count === 0) {
      throw new AppException(ErrorCodes.NOT_FOUND, 'Alert rule not found', 404);
    }
    return { ok: true };
  }

  async evaluateAlerts(now = new Date()) {
    const rules = await this.prisma.alertRule.findMany({
      where: { enabled: true },
      select: {
        id: true,
        workspaceId: true,
        serviceId: true,
        name: true,
        metric: true,
        comparator: true,
        threshold: true,
        windowMinutes: true,
      },
    });
    if (rules.length === 0) return { evaluated: 0, triggered: 0 };
    let triggered = 0;
    for (const rule of rules) {
      const since = new Date(now.getTime() - rule.windowMinutes * 60 * 1000);
      const samples = await this.prisma.serviceMetric.findMany({
        where: {
          workspaceId: rule.workspaceId,
          ...(rule.serviceId ? { serviceId: rule.serviceId } : {}),
          sampledAt: { gte: since },
        },
        select: { cpuPercent: true, memoryBytes: true, memoryLimitBytes: true },
      });
      if (samples.length === 0) continue;
      const values = samples.map((sample) =>
        rule.metric === 'CPU_PERCENT'
          ? sample.cpuPercent
          : sample.memoryLimitBytes > 0n
            ? (Number(sample.memoryBytes) / Number(sample.memoryLimitBytes)) * 100
            : 0,
      );
      const average = values.reduce((sum, value) => sum + value, 0) / values.length;
      const matched =
        rule.comparator === 'ABOVE' ? average >= rule.threshold : average <= rule.threshold;
      if (!matched) continue;
      const bucket = Math.floor(now.getTime() / (rule.windowMinutes * 60 * 1000));
      const created = await this.notifications.notify({
        workspaceId: rule.workspaceId,
        type: 'RESOURCE_EXHAUSTION',
        dedupKey: `alert:${rule.id}:${bucket}`,
        metadata: {
          alertId: rule.id,
          name: rule.name,
          metric: rule.metric,
          comparator: rule.comparator,
          threshold: rule.threshold,
          average,
          serviceId: rule.serviceId,
        },
      });
      if (created) triggered += 1;
    }
    return { evaluated: rules.length, triggered };
  }
}
