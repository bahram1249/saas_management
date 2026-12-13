import { Injectable } from '@nestjs/common';
import { EnvVarScope, EnvVarType, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.module';
import { AuditService } from '../audit/audit.service';
import { EncryptionService } from '../security/encryption.service';
import { AppException, ErrorCodes } from '../common/app-exception';
import type { CreateVariableDto, ImportVariablesDto, UpdateVariableDto } from './variables.dto';

interface Actor {
  userId: string;
  workspaceId: string;
}

const MASK = '••••••••';

@Injectable()
export class VariablesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly encryption: EncryptionService,
  ) {}

  async list(workspaceId: string, scope?: EnvVarScope, scopeId?: string) {
    const items = await this.prisma.environmentVariable.findMany({
      where: { workspaceId, ...(scope ? { scope } : {}), ...(scopeId ? { scopeId } : {}) },
      orderBy: [{ key: 'asc' }],
      select: {
        id: true,
        scope: true,
        scopeId: true,
        key: true,
        type: true,
        isProtected: true,
        referenceServiceId: true,
        referenceKey: true,
        updatedAt: true,
        valueEncrypted: true,
      },
    });
    return {
      items: items.map(({ valueEncrypted, ...variable }) => ({
        ...variable,
        value:
          variable.type === 'SECRET'
            ? MASK
            : variable.type === 'REFERENCE'
              ? `${variable.referenceServiceId ?? ''}:${variable.referenceKey ?? ''}`
              : this.encryption.decrypt(valueEncrypted),
        masked: variable.type === 'SECRET',
      })),
    };
  }

  async create(actor: Actor, dto: CreateVariableDto) {
    await this.requireScope(actor.workspaceId, dto.scope, dto.scopeId);
    const type = dto.type ?? 'PLAIN';
    let referenceServiceId: string | null = null;
    let referenceKey: string | null = null;
    if (type === 'REFERENCE') {
      if (!dto.referenceServiceId || !dto.referenceKey) {
        throw new AppException(
          ErrorCodes.VALIDATION_FAILED,
          'referenceServiceId and referenceKey are required for a reference variable',
          400,
        );
      }
      if (dto.referenceServiceId === dto.scopeId && dto.scope === 'SERVICE') {
        throw new AppException(
          ErrorCodes.VARIABLE_REFERENCE_CYCLE,
          'A service cannot reference itself',
          400,
        );
      }
      const target = await this.prisma.service.findFirst({
        where: {
          id: dto.referenceServiceId,
          workspaceId: actor.workspaceId,
          deletedAt: null,
        },
        select: { id: true },
      });
      if (!target) {
        throw new AppException(ErrorCodes.SERVICE_NOT_FOUND, 'Referenced service not found', 404);
      }
      referenceServiceId = dto.referenceServiceId;
      referenceKey = dto.referenceKey;
    }
    const existing = await this.prisma.environmentVariable.findUnique({
      where: { scope_scopeId_key: { scope: dto.scope, scopeId: dto.scopeId, key: dto.key } },
      select: { id: true },
    });
    if (existing) {
      throw new AppException(
        ErrorCodes.CONFLICT,
        'This variable key already exists in the scope',
        409,
      );
    }
    const variable = await this.prisma.environmentVariable.create({
      data: {
        workspaceId: actor.workspaceId,
        scope: dto.scope,
        scopeId: dto.scopeId,
        key: dto.key,
        valueEncrypted: this.encryption.encrypt(type === 'REFERENCE' ? '' : dto.value),
        type,
        referenceServiceId,
        referenceKey,
        isProtected: dto.isProtected ?? false,
        updatedById: actor.userId,
      },
      select: {
        id: true,
        scope: true,
        scopeId: true,
        key: true,
        type: true,
        isProtected: true,
        referenceServiceId: true,
        referenceKey: true,
        updatedAt: true,
      },
    });
    await this.bumpConfig(dto.scope, dto.scopeId);
    await this.audit.record({
      workspaceId: actor.workspaceId,
      actorUserId: actor.userId,
      action: 'variable.created',
      targetType: 'environment_variable',
      targetId: variable.id,
      metadata: { key: dto.key, scope: dto.scope, type },
    });
    return {
      ...variable,
      value:
        type === 'SECRET'
          ? MASK
          : type === 'REFERENCE'
            ? `${referenceServiceId}:${referenceKey}`
            : dto.value,
      masked: type === 'SECRET',
    };
  }

  async update(actor: Actor, variableId: string, dto: UpdateVariableDto) {
    const variable = await this.prisma.environmentVariable.findFirst({
      where: { id: variableId, workspaceId: actor.workspaceId },
    });
    if (!variable) {
      throw new AppException(ErrorCodes.VARIABLE_NOT_FOUND, 'Variable not found', 404);
    }
    const type = dto.type ?? variable.type;
    if (type === 'REFERENCE') {
      throw new AppException(
        ErrorCodes.VARIABLE_TYPE_UNSUPPORTED,
        'Reference variables are not available yet',
        400,
      );
    }
    const updated = await this.prisma.environmentVariable.update({
      where: { id: variableId },
      data: {
        ...(dto.value !== undefined ? { valueEncrypted: this.encryption.encrypt(dto.value) } : {}),
        ...(dto.type !== undefined ? { type: dto.type } : {}),
        ...(dto.isProtected !== undefined ? { isProtected: dto.isProtected } : {}),
        updatedById: actor.userId,
      },
      select: {
        id: true,
        scope: true,
        scopeId: true,
        key: true,
        type: true,
        isProtected: true,
        updatedAt: true,
      },
    });
    await this.bumpConfig(variable.scope, variable.scopeId);
    await this.audit.record({
      workspaceId: actor.workspaceId,
      actorUserId: actor.userId,
      action: 'variable.updated',
      targetType: 'environment_variable',
      targetId: variable.id,
      metadata: { key: variable.key, scope: variable.scope, valueChanged: dto.value !== undefined },
    });
    return {
      ...updated,
      value: updated.type === 'SECRET' ? MASK : (dto.value ?? undefined),
      masked: updated.type === 'SECRET',
    };
  }

  async remove(actor: Actor, variableId: string) {
    const variable = await this.prisma.environmentVariable.findFirst({
      where: { id: variableId, workspaceId: actor.workspaceId },
    });
    if (!variable) {
      throw new AppException(ErrorCodes.VARIABLE_NOT_FOUND, 'Variable not found', 404);
    }
    await this.prisma.environmentVariable.delete({ where: { id: variable.id } });
    await this.bumpConfig(variable.scope, variable.scopeId);
    await this.audit.record({
      workspaceId: actor.workspaceId,
      actorUserId: actor.userId,
      action: 'variable.deleted',
      targetType: 'environment_variable',
      targetId: variable.id,
      metadata: { key: variable.key, scope: variable.scope },
    });
    return { ok: true };
  }

  async import(actor: Actor, dto: ImportVariablesDto) {
    await this.requireScope(actor.workspaceId, dto.scope, dto.scopeId);
    const entries = parseDotenv(dto.content);
    let created = 0;
    let updated = 0;
    for (const entry of entries) {
      const existing = await this.prisma.environmentVariable.findUnique({
        where: {
          scope_scopeId_key: { scope: dto.scope, scopeId: dto.scopeId, key: entry.key },
        },
        select: { id: true },
      });
      if (existing) {
        await this.prisma.environmentVariable.update({
          where: { id: existing.id },
          data: {
            valueEncrypted: this.encryption.encrypt(entry.value),
            updatedById: actor.userId,
          },
        });
        updated += 1;
      } else {
        await this.prisma.environmentVariable.create({
          data: {
            workspaceId: actor.workspaceId,
            scope: dto.scope,
            scopeId: dto.scopeId,
            key: entry.key,
            valueEncrypted: this.encryption.encrypt(entry.value),
            type: 'PLAIN',
            updatedById: actor.userId,
          },
        });
        created += 1;
      }
    }
    await this.bumpConfig(dto.scope, dto.scopeId);
    await this.audit.record({
      workspaceId: actor.workspaceId,
      actorUserId: actor.userId,
      action: 'variable.bulk_imported',
      targetType: 'environment_variable',
      metadata: { scope: dto.scope, created, updated },
    });
    return { created, updated };
  }

  async resolveForService(serviceId: string): Promise<{
    env: Record<string, string>;
    configVersion: number;
  }> {
    const root = await this.prisma.service.findUnique({
      where: { id: serviceId },
      select: { projectId: true, environmentId: true, configVersion: true },
    });
    if (!root) throw new AppException(ErrorCodes.SERVICE_NOT_FOUND, 'Service not found', 404);

    const cache = new Map<string, Record<string, string>>();
    const resolve = async (id: string, stack: Set<string>): Promise<Record<string, string>> => {
      const cached = cache.get(id);
      if (cached) return cached;
      if (stack.has(id)) {
        throw new AppException(
          ErrorCodes.VARIABLE_REFERENCE_CYCLE,
          'Environment variable reference cycle detected',
          409,
        );
      }
      const service = await this.prisma.service.findUnique({
        where: { id },
        select: { projectId: true, environmentId: true },
      });
      if (!service) return {};
      const variables = await this.prisma.environmentVariable.findMany({
        where: {
          OR: [
            { scope: 'PROJECT', scopeId: service.projectId },
            { scope: 'ENVIRONMENT', scopeId: service.environmentId },
            { scope: 'SERVICE', scopeId: id },
          ],
        },
        select: {
          scope: true,
          key: true,
          valueEncrypted: true,
          type: true,
          referenceServiceId: true,
          referenceKey: true,
        },
      });
      const env: Record<string, string> = {};
      const nextStack = new Set(stack).add(id);
      for (const scope of ['PROJECT', 'ENVIRONMENT', 'SERVICE'] as const) {
        for (const variable of variables.filter((item) => item.scope === scope)) {
          if (variable.type === 'REFERENCE') {
            if (!variable.referenceServiceId || !variable.referenceKey) continue;
            const target = await resolve(variable.referenceServiceId, nextStack);
            const value = target[variable.referenceKey];
            if (value !== undefined) env[variable.key] = value;
          } else {
            env[variable.key] = this.encryption.decrypt(variable.valueEncrypted);
          }
        }
      }
      cache.set(id, env);
      return env;
    };

    return { env: await resolve(serviceId, new Set()), configVersion: root.configVersion };
  }

  private async requireScope(workspaceId: string, scope: EnvVarScope, scopeId: string) {
    if (scope === 'PROJECT') {
      const project = await this.prisma.project.findFirst({
        where: { id: scopeId, workspaceId },
        select: { id: true },
      });
      if (!project) throw new AppException(ErrorCodes.PROJECT_NOT_FOUND, 'Project not found', 404);
      return;
    }
    if (scope === 'ENVIRONMENT') {
      const environment = await this.prisma.environment.findFirst({
        where: { id: scopeId, project: { workspaceId } },
        select: { id: true },
      });
      if (!environment) {
        throw new AppException(ErrorCodes.ENVIRONMENT_NOT_FOUND, 'Environment not found', 404);
      }
      return;
    }
    const service = await this.prisma.service.findFirst({
      where: { id: scopeId, workspaceId, deletedAt: null },
      select: { id: true },
    });
    if (!service) throw new AppException(ErrorCodes.SERVICE_NOT_FOUND, 'Service not found', 404);
  }

  private async bumpConfig(scope: EnvVarScope, scopeId: string) {
    if (scope === 'PROJECT') {
      await this.prisma.service.updateMany({
        where: { projectId: scopeId, deletedAt: null },
        data: { configVersion: { increment: 1 } },
      });
    } else if (scope === 'ENVIRONMENT') {
      await this.prisma.service.updateMany({
        where: { environmentId: scopeId, deletedAt: null },
        data: { configVersion: { increment: 1 } },
      });
    } else {
      await this.prisma.service.updateMany({
        where: { id: scopeId },
        data: { configVersion: { increment: 1 } },
      });
    }
  }
}

function parseDotenv(content: string): Array<{ key: string; value: string }> {
  const entries: Array<{ key: string; value: string }> = [];
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const normalized = line.startsWith('export ') ? line.slice(7).trim() : line;
    const index = normalized.indexOf('=');
    if (index <= 0) continue;
    const key = normalized.slice(0, index).trim().toUpperCase();
    if (!/^[A-Z_][A-Z0-9_]{0,127}$/.test(key)) continue;
    let value = normalized.slice(index + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    entries.push({ key, value });
    if (entries.length > 500) break;
  }
  return entries;
}

export { parseDotenv, MASK };
