import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { WorkspaceRole } from '@prisma/client';
import type { Request } from 'express';
import { PrismaService } from '../prisma/prisma.module';
import { AppException, ErrorCodes } from './app-exception';
import { hasMinRole } from './roles';
import { MIN_ROLE_KEY } from './decorators/min-role.decorator';

@Injectable()
export class WorkspaceAccessGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    const auth = request.auth;
    if (!auth) throw new AppException(ErrorCodes.UNAUTHENTICATED, 'Authentication required', 401);

    const rawWorkspaceId = request.params.workspaceId;
    const workspaceId = typeof rawWorkspaceId === 'string' ? rawWorkspaceId : rawWorkspaceId?.[0];
    if (!workspaceId) {
      throw new AppException(ErrorCodes.WORKSPACE_NOT_FOUND, 'Workspace not found', 404);
    }
    if (auth.tokenWorkspaceId && auth.tokenWorkspaceId !== workspaceId) {
      throw new AppException(ErrorCodes.WORKSPACE_NOT_FOUND, 'Workspace not found', 404);
    }

    const membership = await this.prisma.membership.findUnique({
      where: { workspaceId_userId: { workspaceId, userId: auth.user.id } },
      select: { role: true },
    });
    if (!membership) {
      throw new AppException(ErrorCodes.WORKSPACE_NOT_FOUND, 'Workspace not found', 404);
    }

    const required = this.reflector.getAllAndOverride<WorkspaceRole | undefined>(MIN_ROLE_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (required && !hasMinRole(membership.role, required)) {
      throw new AppException(
        ErrorCodes.WORKSPACE_ROLE_REQUIRED,
        'Your role does not allow this action',
        403,
      );
    }

    request.workspace = { id: workspaceId, role: membership.role };
    return true;
  }
}
