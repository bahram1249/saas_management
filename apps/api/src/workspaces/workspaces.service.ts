import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma, WorkspaceRole } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.module';
import { AuditService } from '../audit/audit.service';
import { AppException, ErrorCodes } from '../common/app-exception';
import { randomToken, sha256 } from '../common/security';
import { MailService } from '../mail/mail.service';
import { roleRank } from '../common/roles';
import { randomSlug, slugify } from '../common/slug';

interface Actor {
  userId: string;
  workspaceId: string;
  role: WorkspaceRole;
}

@Injectable()
export class WorkspacesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly config: ConfigService,
    private readonly mail: MailService,
  ) {}

  async create(userId: string, input: { name: string; slug?: string }) {
    const base = input.slug ?? slugify(input.name, 'workspace');
    let slug = base;
    for (let attempt = 0; attempt < 6; attempt += 1) {
      const existing = await this.prisma.workspace.findUnique({
        where: { slug },
        select: { id: true },
      });
      if (!existing) break;
      if (input.slug)
        throw new AppException(ErrorCodes.SLUG_TAKEN, 'Workspace slug is already used', 409, [
          { field: 'slug', code: 'SLUG_TAKEN' },
        ]);
      slug = randomSlug(base);
    }

    const workspace = await this.prisma.$transaction(async (tx) => {
      const created = await tx.workspace.create({
        data: {
          name: input.name,
          slug,
          createdByUserId: userId,
          memberships: { create: { userId, role: 'OWNER' } },
          wallet: { create: {} },
        },
      });
      return created;
    });

    await this.audit.record({
      workspaceId: workspace.id,
      actorUserId: userId,
      action: 'workspace.created',
      targetType: 'workspace',
      targetId: workspace.id,
      metadata: { name: workspace.name },
    });

    return this.detail(workspace.id, 'OWNER');
  }

  async detail(workspaceId: string, role: WorkspaceRole) {
    const workspace = await this.prisma.workspace.findUnique({
      where: { id: workspaceId },
      select: {
        id: true,
        name: true,
        slug: true,
        createdAt: true,
        _count: {
          select: {
            projects: true,
            memberships: true,
            services: { where: { deletedAt: null } },
          },
        },
      },
    });
    if (!workspace)
      throw new AppException(ErrorCodes.WORKSPACE_NOT_FOUND, 'Workspace not found', 404);
    return {
      id: workspace.id,
      name: workspace.name,
      slug: workspace.slug,
      role,
      createdAt: workspace.createdAt,
      projectCount: workspace._count.projects,
      memberCount: workspace._count.memberships,
      serviceCount: workspace._count.services,
    };
  }

  async update(actor: Actor, input: { name?: string; slug?: string }) {
    if (input.slug && input.slug !== (await this.currentSlug(actor.workspaceId))) {
      const existing = await this.prisma.workspace.findUnique({
        where: { slug: input.slug },
        select: { id: true },
      });
      if (existing)
        throw new AppException(ErrorCodes.SLUG_TAKEN, 'Workspace slug is already used', 409);
    }
    const workspace = await this.prisma.workspace.update({
      where: { id: actor.workspaceId },
      data: {
        ...(input.name ? { name: input.name } : {}),
        ...(input.slug ? { slug: input.slug } : {}),
      },
    });
    await this.audit.record({
      workspaceId: actor.workspaceId,
      actorUserId: actor.userId,
      action: 'workspace.updated',
      targetType: 'workspace',
      targetId: workspace.id,
      metadata: { name: workspace.name, slug: workspace.slug },
    });
    return this.detail(workspace.id, actor.role);
  }

  async members(workspaceId: string) {
    const members = await this.prisma.membership.findMany({
      where: { workspaceId },
      select: {
        id: true,
        role: true,
        createdAt: true,
        user: { select: { id: true, name: true, email: true, locale: true } },
      },
      orderBy: { createdAt: 'asc' },
    });
    return { items: members };
  }

  async changeRole(actor: Actor, targetUserId: string, role: WorkspaceRole) {
    if (role === 'OWNER' && actor.role !== 'OWNER') {
      throw new AppException(
        ErrorCodes.WORKSPACE_ROLE_REQUIRED,
        'Only owners can grant ownership',
        403,
      );
    }
    const target = await this.membershipOr404(actor.workspaceId, targetUserId);
    if (target.role === 'OWNER' && actor.role !== 'OWNER') {
      throw new AppException(
        ErrorCodes.WORKSPACE_ROLE_REQUIRED,
        'Only owners can change another owner',
        403,
      );
    }
    if (target.role === 'OWNER' && role !== 'OWNER') {
      await this.assertNotLastOwner(actor.workspaceId);
    }
    const updated = await this.prisma.membership.update({
      where: { id: target.id },
      data: { role },
    });
    await this.audit.record({
      workspaceId: actor.workspaceId,
      actorUserId: actor.userId,
      action: 'member.role_changed',
      targetType: 'user',
      targetId: targetUserId,
      metadata: { from: target.role, to: role },
    });
    return { id: updated.id, role: updated.role };
  }

  async removeMember(actor: Actor, targetUserId: string) {
    if (actor.userId === targetUserId) {
      throw new AppException(ErrorCodes.CANNOT_REMOVE_SELF, 'You cannot remove yourself', 409);
    }
    const target = await this.membershipOr404(actor.workspaceId, targetUserId);
    if (roleRank(target.role) >= roleRank(actor.role)) {
      throw new AppException(
        ErrorCodes.WORKSPACE_ROLE_REQUIRED,
        'You cannot remove a member at or above your role',
        403,
      );
    }
    if (target.role === 'OWNER') await this.assertNotLastOwner(actor.workspaceId);
    await this.prisma.membership.delete({ where: { id: target.id } });
    await this.audit.record({
      workspaceId: actor.workspaceId,
      actorUserId: actor.userId,
      action: 'member.removed',
      targetType: 'user',
      targetId: targetUserId,
    });
    return { ok: true };
  }

  async invite(actor: Actor, emailInput: string, role: WorkspaceRole) {
    const email = emailInput.trim().toLowerCase();
    const existingMember = await this.prisma.membership.findFirst({
      where: { workspaceId: actor.workspaceId, user: { email } },
      select: { id: true },
    });
    if (existingMember) {
      throw new AppException(ErrorCodes.MEMBERSHIP_EXISTS, 'This user is already a member', 409);
    }
    const pending = await this.prisma.invitation.findFirst({
      where: {
        workspaceId: actor.workspaceId,
        email,
        acceptedAt: null,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      select: { id: true },
    });
    if (pending) {
      throw new AppException(
        ErrorCodes.INVITATION_PENDING_EXISTS,
        'An invitation is already pending',
        409,
      );
    }

    const token = randomToken(24);
    const invitation = await this.prisma.invitation.create({
      data: {
        workspaceId: actor.workspaceId,
        email,
        role,
        tokenHash: sha256(token),
        invitedById: actor.userId,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      },
      select: { id: true, email: true, role: true, expiresAt: true, createdAt: true },
    });
    await this.audit.record({
      workspaceId: actor.workspaceId,
      actorUserId: actor.userId,
      action: 'invitation.created',
      targetType: 'invitation',
      targetId: invitation.id,
      metadata: { email, role },
    });

    await this.mail.sendInvitation({
      to: email,
      inviterName: actor.userId
        ? ((
            await this.prisma.user.findUnique({
              where: { id: actor.userId },
              select: { name: true },
            })
          )?.name ?? 'AbarHost')
        : 'AbarHost',
      workspaceName:
        (
          await this.prisma.workspace.findUnique({
            where: { id: actor.workspaceId },
            select: { name: true },
          })
        )?.name ?? 'AbarHost',
      role,
      token,
    });
    const isProduction = this.config.get<string>('NODE_ENV') === 'production';
    return {
      ...invitation,
      // Shown once to the admitting admin (also used for email delivery when a
      // mail provider is configured). Only the token hash is stored.
      acceptToken: token,
      ...(isProduction ? {} : {}),
    };
  }

  async listInvitations(workspaceId: string) {
    const items = await this.prisma.invitation.findMany({
      where: { workspaceId, revokedAt: null, acceptedAt: null, expiresAt: { gt: new Date() } },
      select: {
        id: true,
        email: true,
        role: true,
        expiresAt: true,
        createdAt: true,
        invitedBy: { select: { name: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    return { items };
  }

  async revokeInvitation(actor: Actor, invitationId: string) {
    const invitation = await this.prisma.invitation.findFirst({
      where: { id: invitationId, workspaceId: actor.workspaceId },
    });
    if (!invitation) throw new AppException(ErrorCodes.NOT_FOUND, 'Invitation not found', 404);
    await this.prisma.invitation.update({
      where: { id: invitation.id },
      data: { revokedAt: new Date() },
    });
    await this.audit.record({
      workspaceId: actor.workspaceId,
      actorUserId: actor.userId,
      action: 'invitation.revoked',
      targetType: 'invitation',
      targetId: invitation.id,
    });
    return { ok: true };
  }

  async previewInvitation(token: string) {
    const invitation = await this.prisma.invitation.findUnique({
      where: { tokenHash: sha256(token) },
      select: {
        email: true,
        role: true,
        expiresAt: true,
        acceptedAt: true,
        revokedAt: true,
        workspace: { select: { name: true, slug: true } },
        invitedBy: { select: { name: true } },
      },
    });
    if (
      !invitation ||
      invitation.acceptedAt ||
      invitation.revokedAt ||
      invitation.expiresAt.getTime() < Date.now()
    ) {
      throw new AppException(
        ErrorCodes.INVITATION_INVALID,
        'Invitation is invalid or expired',
        400,
      );
    }
    return {
      workspaceName: invitation.workspace.name,
      workspaceSlug: invitation.workspace.slug,
      invitedByName: invitation.invitedBy.name,
      email: invitation.email,
      role: invitation.role,
      expiresAt: invitation.expiresAt,
    };
  }

  async acceptInvitation(userId: string, userEmail: string, token: string) {
    const invitation = await this.prisma.invitation.findUnique({
      where: { tokenHash: sha256(token) },
      include: { workspace: { select: { id: true, name: true, slug: true } } },
    });
    if (
      !invitation ||
      invitation.acceptedAt ||
      invitation.revokedAt ||
      invitation.expiresAt.getTime() < Date.now()
    ) {
      throw new AppException(
        ErrorCodes.INVITATION_INVALID,
        'Invitation is invalid or expired',
        400,
      );
    }
    if (invitation.email.toLowerCase() !== userEmail.toLowerCase()) {
      throw new AppException(
        ErrorCodes.INVITATION_INVALID,
        'Sign in with the invited email address to accept',
        403,
      );
    }

    await this.prisma.$transaction(async (tx) => {
      const existing = await tx.membership.findUnique({
        where: { workspaceId_userId: { workspaceId: invitation.workspaceId, userId } },
      });
      if (!existing) {
        await tx.membership.create({
          data: { workspaceId: invitation.workspaceId, userId, role: invitation.role },
        });
      }
      await tx.invitation.update({
        where: { id: invitation.id },
        data: { acceptedAt: new Date() },
      });
    });

    await this.audit.record({
      workspaceId: invitation.workspaceId,
      actorUserId: userId,
      action: 'invitation.accepted',
      targetType: 'invitation',
      targetId: invitation.id,
      metadata: { role: invitation.role },
    });

    return { workspace: invitation.workspace, role: invitation.role };
  }

  private async membershipOr404(workspaceId: string, userId: string) {
    const membership = await this.prisma.membership.findUnique({
      where: { workspaceId_userId: { workspaceId, userId } },
    });
    if (!membership) throw new AppException(ErrorCodes.NOT_FOUND, 'Member not found', 404);
    return membership;
  }

  private async assertNotLastOwner(workspaceId: string) {
    const owners = await this.prisma.membership.count({
      where: { workspaceId, role: 'OWNER' },
    });
    if (owners <= 1) {
      throw new AppException(
        ErrorCodes.LAST_OWNER_REQUIRED,
        'Workspace must keep at least one owner',
        409,
      );
    }
  }

  private async currentSlug(workspaceId: string): Promise<string> {
    const workspace = await this.prisma.workspace.findUniqueOrThrow({
      where: { id: workspaceId },
      select: { slug: true },
    });
    return workspace.slug;
  }
}
