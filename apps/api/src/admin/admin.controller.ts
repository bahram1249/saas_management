import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { PrismaService } from '../prisma/prisma.module';
import { PlatformAdminGuard } from '../common/platform-admin.guard';

@ApiTags('admin')
@UseGuards(PlatformAdminGuard)
@Controller('admin')
export class AdminController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('overview')
  async overview() {
    const [users, workspaces, projects, services, deployments, audit] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.workspace.count(),
      this.prisma.project.count(),
      this.prisma.service.count({ where: { deletedAt: null } }),
      this.prisma.deployment.count(),
      this.prisma.auditEvent.findMany({
        orderBy: { createdAt: 'desc' },
        take: 10,
        select: {
          id: true,
          action: true,
          targetType: true,
          createdAt: true,
          workspace: { select: { name: true } },
          actor: { select: { name: true } },
        },
      }),
    ]);
    return {
      counts: { users, workspaces, projects, services, deployments },
      recentAudit: audit,
    };
  }

  @Get('users')
  async users() {
    const items = await this.prisma.user.findMany({
      orderBy: { createdAt: 'desc' },
      take: 100,
      select: {
        id: true,
        name: true,
        email: true,
        locale: true,
        isPlatformAdmin: true,
        createdAt: true,
        _count: { select: { memberships: true } },
      },
    });
    return {
      items: items.map(({ _count, ...user }) => ({ ...user, workspaceCount: _count.memberships })),
    };
  }
}
