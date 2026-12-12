import { Injectable } from '@nestjs/common';
import { Prisma, ServiceKind } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.module';
import { AuditService } from '../audit/audit.service';
import { AppException, ErrorCodes } from '../common/app-exception';
import type { CreateTemplateDto, UpdateTemplateDto } from './templates.dto';

export interface TemplateVersion {
  version: string;
  image: string;
  port?: number;
  deprecated?: boolean;
  license?: string;
}

const templateSelect = {
  id: true,
  key: true,
  name: true,
  category: true,
  description: true,
  icon: true,
  versions: true,
  dockerImage: true,
  defaultPort: true,
  defaultCpuMillicores: true,
  defaultMemoryMb: true,
  defaultStorageMb: true,
  configSchema: true,
  enabled: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.ServiceTemplateSelect;

export function parseVersions(value: Prisma.JsonValue): TemplateVersion[] {
  if (!Array.isArray(value)) return [];
  const versions: TemplateVersion[] = [];
  for (const entry of value) {
    if (typeof entry !== 'object' || entry === null) continue;
    const record = entry as Record<string, unknown>;
    if (typeof record.version !== 'string' || typeof record.image !== 'string') continue;
    versions.push({
      version: record.version,
      image: record.image,
      port: typeof record.port === 'number' ? record.port : undefined,
      deprecated: record.deprecated === true,
      license: typeof record.license === 'string' ? record.license : undefined,
    });
  }
  return versions;
}

@Injectable()
export class TemplatesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async listEnabled() {
    const templates = await this.prisma.serviceTemplate.findMany({
      where: { enabled: true },
      orderBy: [{ category: 'asc' }, { name: 'asc' }],
      select: templateSelect,
    });
    return {
      items: templates.map((template) => ({
        ...template,
        parsedVersions: parseVersions(template.versions),
      })),
    };
  }

  async listAdmin() {
    return this.prisma.serviceTemplate.findMany({
      orderBy: [{ category: 'asc' }, { name: 'asc' }],
      select: templateSelect,
    });
  }

  async create(actorId: string, dto: CreateTemplateDto) {
    this.validateVersions(dto.versions);
    const template = await this.prisma.serviceTemplate.create({
      data: {
        key: dto.key,
        name: dto.name,
        category: dto.category,
        description: dto.description,
        icon: dto.icon ?? null,
        versions: dto.versions as Prisma.InputJsonValue,
        dockerImage: dto.dockerImage ?? null,
        defaultPort: dto.defaultPort ?? null,
        defaultCpuMillicores: dto.defaultCpuMillicores ?? 250,
        defaultMemoryMb: dto.defaultMemoryMb ?? 256,
        defaultStorageMb: dto.defaultStorageMb ?? 0,
        configSchema: (dto.configSchema ?? {}) as Prisma.InputJsonValue,
        enabled: dto.enabled ?? true,
      },
      select: templateSelect,
    });
    await this.audit.record({
      actorUserId: actorId,
      action: 'template.created',
      targetType: 'service_template',
      targetId: template.id,
      metadata: { key: template.key },
    });
    return template;
  }

  async update(actorId: string, templateId: string, dto: UpdateTemplateDto) {
    if (dto.versions) this.validateVersions(dto.versions);
    const template = await this.prisma.serviceTemplate.update({
      where: { id: templateId },
      data: {
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.description !== undefined ? { description: dto.description } : {}),
        ...(dto.versions !== undefined ? { versions: dto.versions as Prisma.InputJsonValue } : {}),
        ...(dto.enabled !== undefined ? { enabled: dto.enabled } : {}),
        ...(dto.configSchema !== undefined
          ? { configSchema: dto.configSchema as Prisma.InputJsonValue }
          : {}),
      },
      select: templateSelect,
    });
    await this.audit.record({
      actorUserId: actorId,
      action: 'template.updated',
      targetType: 'service_template',
      targetId: template.id,
      metadata: { enabled: template.enabled },
    });
    return template;
  }

  async resolve(key: string, version: string) {
    const template = await this.prisma.serviceTemplate.findUnique({
      where: { key },
      select: templateSelect,
    });
    if (!template || !template.enabled) {
      throw new AppException(ErrorCodes.TEMPLATE_NOT_FOUND, 'Template not found', 404);
    }
    const selected = parseVersions(template.versions).find((entry) => entry.version === version);
    if (!selected) {
      throw new AppException(
        ErrorCodes.TEMPLATE_VERSION_NOT_FOUND,
        'Template version not found',
        404,
      );
    }
    const schema = (template.configSchema ?? {}) as Record<string, unknown>;
    if (schema.requiresDeployment === true) {
      throw new AppException(
        ErrorCodes.TEMPLATE_REQUIRES_DEPLOYMENT,
        'This template requires a source deployment (Phase 09)',
        409,
      );
    }
    if (schema.volume && typeof schema.volume === 'object') {
      throw new AppException(
        ErrorCodes.TEMPLATE_REQUIRES_STORAGE,
        'This template requires a persistent volume; database provisioning is available after the storage flow is finalized',
        409,
      );
    }
    return {
      template,
      version: selected,
      schema,
      category: template.category as ServiceKind,
    };
  }

  validateVersions(value: unknown[]) {
    const parsed = parseVersions(value as Prisma.JsonValue);
    if (parsed.length === 0) {
      throw new AppException(
        ErrorCodes.VALIDATION_FAILED,
        'At least one valid version with version and image is required',
        400,
      );
    }
    const seen = new Set<string>();
    for (const entry of parsed) {
      if (seen.has(entry.version)) {
        throw new AppException(ErrorCodes.VALIDATION_FAILED, 'Duplicate template version', 400);
      }
      if (
        !/^[a-z0-9][a-z0-9._/-]*(?::[A-Za-z0-9._-]+)?(?:@sha256:[a-f0-9]{64})?$/.test(entry.image)
      ) {
        throw new AppException(ErrorCodes.VALIDATION_FAILED, 'Invalid template image', 400);
      }
      seen.add(entry.version);
    }
  }
}
