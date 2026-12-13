import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.module';
import { AppException, ErrorCodes } from '../common/app-exception';

@Injectable()
export class EntitlementsService {
  constructor(private readonly prisma: PrismaService) {}

  async limits(workspaceId: string) {
    const subscription = await this.prisma.subscription.findUnique({
      where: { workspaceId },
      include: { plan: true },
    });
    if (!subscription || !subscription.plan.isActive) return null;
    if (subscription.status === 'SUSPENDED' || subscription.status === 'EXPIRED') {
      throw new AppException(
        ErrorCodes.SUBSCRIPTION_SUSPENDED,
        'The workspace subscription is suspended',
        402,
      );
    }
    return subscription;
  }

  private async usage(workspaceId: string) {
    const [projects, services, domains, members, resources, volumes] = await Promise.all([
      this.prisma.project.count({ where: { workspaceId } }),
      this.prisma.service.count({ where: { workspaceId, deletedAt: null } }),
      this.prisma.domain.count({ where: { workspaceId } }),
      this.prisma.membership.count({ where: { workspaceId } }),
      this.prisma.service.aggregate({
        where: { workspaceId, deletedAt: null },
        _sum: { cpuMillicores: true, memoryMb: true },
      }),
      this.prisma.volume.aggregate({
        where: { workspaceId, status: { not: 'DELETING' } },
        _sum: { sizeMb: true },
      }),
    ]);
    return {
      projects,
      services,
      domains,
      members,
      cpuMillicores: resources._sum.cpuMillicores ?? 0,
      memoryMb: resources._sum.memoryMb ?? 0,
      storageMb: volumes._sum?.sizeMb ?? 0,
    };
  }

  async assertProjectCreate(workspaceId: string) {
    const subscription = await this.limits(workspaceId);
    if (!subscription) return;
    const usage = await this.usage(workspaceId);
    if (usage.projects >= subscription.plan.projectsLimit) {
      throw new AppException(ErrorCodes.LIMIT_REACHED, 'Project limit reached', 402);
    }
  }

  async assertServiceCreate(
    workspaceId: string,
    input: { cpuMillicores: number; memoryMb: number },
  ) {
    const subscription = await this.limits(workspaceId);
    if (!subscription) return;
    const usage = await this.usage(workspaceId);
    const plan = subscription.plan;
    if (usage.services >= plan.servicesLimit) {
      throw new AppException(ErrorCodes.LIMIT_REACHED, 'Service limit reached', 402);
    }
    if (
      usage.cpuMillicores + input.cpuMillicores > plan.cpuMillicores ||
      usage.memoryMb + input.memoryMb > plan.memoryMb
    ) {
      throw new AppException(ErrorCodes.LIMIT_REACHED, 'Plan CPU or memory limit reached', 402);
    }
  }

  async assertStorage(workspaceId: string, sizeMb: number) {
    const subscription = await this.limits(workspaceId);
    if (!subscription) return;
    const usage = await this.usage(workspaceId);
    if (usage.storageMb + sizeMb > subscription.plan.storageMb) {
      throw new AppException(ErrorCodes.LIMIT_REACHED, 'Plan storage limit reached', 402);
    }
  }

  async assertDomainCreate(workspaceId: string) {
    const subscription = await this.limits(workspaceId);
    if (!subscription) return;
    const usage = await this.usage(workspaceId);
    if (usage.domains >= subscription.plan.domainsLimit) {
      throw new AppException(ErrorCodes.LIMIT_REACHED, 'Domain limit reached', 402);
    }
  }

  async assertMemberInvite(workspaceId: string) {
    const subscription = await this.limits(workspaceId);
    if (!subscription) return;
    const usage = await this.usage(workspaceId);
    if (usage.members >= subscription.plan.membersLimit) {
      throw new AppException(ErrorCodes.LIMIT_REACHED, 'Member limit reached', 402);
    }
  }
}
