import { Injectable } from '@nestjs/common';
import { EnvironmentKind } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.module';
import { AuditService } from '../audit/audit.service';
import { AppException, ErrorCodes } from '../common/app-exception';
import { randomSlug, slugify } from '../common/slug';
import { EntitlementsService } from '../billing/entitlements.service';

interface Actor {
  userId: string;
  workspaceId: string;
}

@Injectable()
export class ProjectsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly entitlements: EntitlementsService,
  ) {}

  async list(workspaceId: string) {
    const projects = await this.prisma.project.findMany({
      where: { workspaceId },
      orderBy: { updatedAt: 'desc' },
      select: {
        id: true,
        name: true,
        slug: true,
        description: true,
        createdAt: true,
        updatedAt: true,
        _count: {
          select: { environments: true, services: { where: { deletedAt: null } } },
        },
        environments: {
          select: { id: true, name: true, slug: true, kind: true },
          orderBy: { createdAt: 'asc' },
        },
      },
    });
    return {
      items: projects.map(({ _count, ...project }) => ({
        ...project,
        environmentCount: _count.environments,
        serviceCount: _count.services,
      })),
    };
  }

  async create(actor: Actor, input: { name: string; slug?: string; description?: string }) {
    await this.entitlements.assertProjectCreate(actor.workspaceId);
    const base = input.slug ?? slugify(input.name, 'project');
    let slug = base;
    for (let attempt = 0; attempt < 6; attempt += 1) {
      const existing = await this.prisma.project.findUnique({
        where: { workspaceId_slug: { workspaceId: actor.workspaceId, slug } },
        select: { id: true },
      });
      if (!existing) break;
      if (input.slug)
        throw new AppException(ErrorCodes.SLUG_TAKEN, 'Project slug is already used', 409);
      slug = randomSlug(base);
    }

    const project = await this.prisma.project.create({
      data: {
        workspaceId: actor.workspaceId,
        name: input.name,
        slug,
        description: input.description || null,
        environments: {
          create: { name: 'Production', slug: 'production', kind: 'PRODUCTION' },
        },
      },
      include: { environments: true },
    });

    await this.audit.record({
      workspaceId: actor.workspaceId,
      actorUserId: actor.userId,
      action: 'project.created',
      targetType: 'project',
      targetId: project.id,
      metadata: { name: project.name },
    });
    return project;
  }

  async detail(workspaceId: string, projectId: string) {
    const project = await this.prisma.project.findFirst({
      where: { id: projectId, workspaceId },
      select: {
        id: true,
        name: true,
        slug: true,
        description: true,
        createdAt: true,
        updatedAt: true,
        environments: {
          orderBy: { createdAt: 'asc' },
          select: {
            id: true,
            name: true,
            slug: true,
            kind: true,
            createdAt: true,
            _count: { select: { services: { where: { deletedAt: null } } } },
          },
        },
        _count: { select: { services: { where: { deletedAt: null } } } },
      },
    });
    if (!project) throw new AppException(ErrorCodes.PROJECT_NOT_FOUND, 'Project not found', 404);
    return {
      ...project,
      serviceCount: project._count.services,
      environments: project.environments.map(({ _count, ...env }) => ({
        ...env,
        serviceCount: _count.services,
      })),
    };
  }

  async update(
    actor: Actor,
    projectId: string,
    input: { name?: string; description?: string; slug?: string },
  ) {
    await this.requireProject(actor.workspaceId, projectId);
    if (input.slug) {
      const existing = await this.prisma.project.findUnique({
        where: { workspaceId_slug: { workspaceId: actor.workspaceId, slug: input.slug } },
        select: { id: true },
      });
      if (existing && existing.id !== projectId) {
        throw new AppException(ErrorCodes.SLUG_TAKEN, 'Project slug is already used', 409);
      }
    }
    const project = await this.prisma.project.update({
      where: { id: projectId },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.description !== undefined ? { description: input.description || null } : {}),
        ...(input.slug !== undefined ? { slug: input.slug } : {}),
      },
    });
    await this.audit.record({
      workspaceId: actor.workspaceId,
      actorUserId: actor.userId,
      action: 'project.updated',
      targetType: 'project',
      targetId: project.id,
      metadata: { name: project.name },
    });
    return project;
  }

  async delete(actor: Actor, projectId: string) {
    const project = await this.requireProject(actor.workspaceId, projectId);
    const services = await this.prisma.service.count({
      where: { projectId, deletedAt: null },
    });
    if (services > 0) {
      throw new AppException(
        ErrorCodes.PROJECT_HAS_SERVICES,
        'Delete or move services before deleting this project',
        409,
      );
    }
    const environments = await this.prisma.environment.count({ where: { projectId } });
    await this.prisma.$transaction([
      this.prisma.environment.deleteMany({ where: { projectId } }),
      this.prisma.project.delete({ where: { id: projectId } }),
    ]);
    await this.audit.record({
      workspaceId: actor.workspaceId,
      actorUserId: actor.userId,
      action: 'project.deleted',
      targetType: 'project',
      targetId: projectId,
      metadata: { name: project.name, slug: project.slug, environmentsRemoved: environments },
    });
    return { ok: true };
  }

  async environments(workspaceId: string, projectId: string) {
    await this.requireProject(workspaceId, projectId);
    const items = await this.prisma.environment.findMany({
      where: { projectId },
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        name: true,
        slug: true,
        kind: true,
        createdAt: true,
        _count: { select: { services: { where: { deletedAt: null } } } },
      },
    });
    return {
      items: items.map(({ _count, ...env }) => ({ ...env, serviceCount: _count.services })),
    };
  }

  async createEnvironment(
    actor: Actor,
    projectId: string,
    input: { name: string; slug?: string; kind?: EnvironmentKind },
  ) {
    await this.requireProject(actor.workspaceId, projectId);
    const base = input.slug ?? slugify(input.name, 'environment');
    let slug = base;
    for (let attempt = 0; attempt < 6; attempt += 1) {
      const existing = await this.prisma.environment.findUnique({
        where: { projectId_slug: { projectId, slug } },
        select: { id: true },
      });
      if (!existing) break;
      if (input.slug)
        throw new AppException(ErrorCodes.SLUG_TAKEN, 'Environment slug is already used', 409);
      slug = randomSlug(base);
    }
    const environment = await this.prisma.environment.create({
      data: {
        projectId,
        name: input.name,
        slug,
        kind: input.kind ?? 'DEVELOPMENT',
      },
    });
    await this.audit.record({
      workspaceId: actor.workspaceId,
      actorUserId: actor.userId,
      action: 'environment.created',
      targetType: 'environment',
      targetId: environment.id,
      metadata: { projectId, name: environment.name },
    });
    return environment;
  }

  async updateEnvironment(
    actor: Actor,
    projectId: string,
    environmentId: string,
    input: { name?: string; kind?: EnvironmentKind },
  ) {
    await this.requireEnvironment(actor.workspaceId, projectId, environmentId);
    const environment = await this.prisma.environment.update({
      where: { id: environmentId },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.kind !== undefined ? { kind: input.kind } : {}),
      },
    });
    await this.audit.record({
      workspaceId: actor.workspaceId,
      actorUserId: actor.userId,
      action: 'environment.updated',
      targetType: 'environment',
      targetId: environment.id,
      metadata: { projectId, name: environment.name },
    });
    return environment;
  }

  async deleteEnvironment(actor: Actor, projectId: string, environmentId: string) {
    const environment = await this.requireEnvironment(actor.workspaceId, projectId, environmentId);
    const services = await this.prisma.service.count({
      where: { environmentId, deletedAt: null },
    });
    if (services > 0) {
      throw new AppException(
        ErrorCodes.ENVIRONMENT_HAS_SERVICES,
        'Delete or move services before deleting this environment',
        409,
      );
    }
    const total = await this.prisma.environment.count({ where: { projectId } });
    if (total <= 1) {
      throw new AppException(
        ErrorCodes.ENVIRONMENT_LAST,
        'A project must keep at least one environment',
        409,
      );
    }
    await this.prisma.environment.delete({ where: { id: environmentId } });
    await this.audit.record({
      workspaceId: actor.workspaceId,
      actorUserId: actor.userId,
      action: 'environment.deleted',
      targetType: 'environment',
      targetId: environmentId,
      metadata: { projectId, name: environment.name },
    });
    return { ok: true };
  }

  private async requireProject(workspaceId: string, projectId: string) {
    const project = await this.prisma.project.findFirst({
      where: { id: projectId, workspaceId },
      select: { id: true, name: true, slug: true },
    });
    if (!project) throw new AppException(ErrorCodes.PROJECT_NOT_FOUND, 'Project not found', 404);
    return project;
  }

  private async requireEnvironment(workspaceId: string, projectId: string, environmentId: string) {
    await this.requireProject(workspaceId, projectId);
    const environment = await this.prisma.environment.findFirst({
      where: { id: environmentId, projectId },
      select: { id: true, name: true },
    });
    if (!environment) {
      throw new AppException(ErrorCodes.ENVIRONMENT_NOT_FOUND, 'Environment not found', 404);
    }
    return environment;
  }
}
