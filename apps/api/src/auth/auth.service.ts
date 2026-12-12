import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma, User, WorkspaceRole } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { MailService } from '../mail/mail.service';
import { PrismaService } from '../prisma/prisma.module';
import { AppException, ErrorCodes } from '../common/app-exception';
import {
  hashPassword,
  randomToken,
  sha256,
  validatePasswordPolicy,
  verifyPassword,
} from '../common/security';
import type { AuthContext } from './auth.types';

export interface RequestMeta {
  ipHash: string | null;
  requestId: string | null;
  userAgent: string | null;
}

export interface SessionResult {
  token: string;
  expiresAt: Date;
  sessionId: string;
}

const MAX_SESSION_TTL_DAYS = 90;

function publicUser(user: User) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    locale: user.locale,
    timezone: user.timezone,
    isPlatformAdmin: user.isPlatformAdmin,
    emailVerified: user.emailVerifiedAt !== null,
    emailVerifiedAt: user.emailVerifiedAt,
    createdAt: user.createdAt,
  };
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private dummyHashPromise: Promise<string> | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly config: ConfigService,
    private readonly mail: MailService,
  ) {}

  private get sessionTtlDays(): number {
    const configured = this.config.get<number>('SESSION_TTL_DAYS') ?? 30;
    return Math.min(configured, MAX_SESSION_TTL_DAYS);
  }

  private async dummyHash(): Promise<string> {
    this.dummyHashPromise ??= hashPassword('not-a-real-password-123');
    return this.dummyHashPromise;
  }

  async register(
    input: { name: string; email: string; password: string },
    meta: RequestMeta,
  ): Promise<{
    user: ReturnType<typeof publicUser>;
    workspaces: unknown[];
    session: SessionResult;
    devVerificationToken?: string;
  }> {
    const email = input.email.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({ where: { email }, select: { id: true } });
    if (existing)
      throw new AppException(ErrorCodes.EMAIL_TAKEN, 'Email is already registered', 409);

    const policyError = validatePasswordPolicy(input.password);
    if (policyError) throw new AppException(ErrorCodes.WEAK_PASSWORD, policyError, 400);

    const passwordHash = await hashPassword(input.password);
    const slugBase = this.slugFromEmail(email);

    const { user, workspace } = await this.prisma.$transaction(async (tx) => {
      const createdUser = await tx.user.create({
        data: { email, name: input.name.trim(), passwordHash },
      });
      const slug = await this.uniqueWorkspaceSlug(tx, slugBase);
      const createdWorkspace = await tx.workspace.create({
        data: {
          name: 'Personal workspace',
          slug,
          createdByUserId: createdUser.id,
          memberships: { create: { userId: createdUser.id, role: 'OWNER' } },
          wallet: { create: {} },
        },
      });
      return { user: createdUser, workspace: createdWorkspace };
    });

    const session = await this.createSession(user.id, meta.userAgent, meta.ipHash);
    await this.audit.record({
      workspaceId: workspace.id,
      actorUserId: user.id,
      action: 'auth.register',
      targetType: 'user',
      targetId: user.id,
      ipHash: meta.ipHash,
      requestId: meta.requestId,
    });

    let devVerificationToken: string | undefined;
    try {
      devVerificationToken = await this.issueEmailVerification(user);
    } catch (error) {
      this.logger.warn(
        `Could not send the verification email for ${email}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }

    return {
      user: publicUser(user),
      workspaces: [{ id: workspace.id, name: workspace.name, slug: workspace.slug, role: 'OWNER' }],
      session,
      ...(devVerificationToken ? { devVerificationToken } : {}),
    };
  }

  private async issueEmailVerification(user: User): Promise<string | undefined> {
    const token = randomToken(32);
    const ttlHours = this.config.get<number>('EMAIL_VERIFICATION_TTL_HOURS') ?? 24;
    await this.prisma.$transaction([
      this.prisma.emailVerificationToken.deleteMany({
        where: { userId: user.id, usedAt: null },
      }),
      this.prisma.emailVerificationToken.create({
        data: {
          userId: user.id,
          tokenHash: sha256(token),
          expiresAt: new Date(Date.now() + ttlHours * 60 * 60 * 1000),
        },
      }),
    ]);
    await this.mail.sendEmailVerification({
      to: user.email,
      name: user.name,
      token,
      locale: user.locale,
    });
    const expose = this.config.get<boolean>('DEV_EXPOSE_VERIFICATION_TOKEN') === true;
    const isProduction = this.config.get<string>('NODE_ENV') === 'production';
    if (expose && !isProduction) {
      this.logger.warn(`Development email verification token for ${user.email}: ${token}`);
      return token;
    }
    return undefined;
  }

  async resendEmailVerification(
    userId: string,
    meta: RequestMeta,
  ): Promise<{ alreadyVerified: boolean; devVerificationToken?: string }> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new AppException(ErrorCodes.UNAUTHENTICATED, 'User not found', 401);
    if (user.emailVerifiedAt) return { alreadyVerified: true };
    const devVerificationToken = await this.issueEmailVerification(user);
    await this.audit.record({
      actorUserId: user.id,
      action: 'auth.email_verification_requested',
      targetType: 'user',
      targetId: user.id,
      ipHash: meta.ipHash,
      requestId: meta.requestId,
    });
    return {
      alreadyVerified: false,
      ...(devVerificationToken ? { devVerificationToken } : {}),
    };
  }

  async verifyEmail(token: string): Promise<{ ok: true }> {
    const record = await this.prisma.emailVerificationToken.findUnique({
      where: { tokenHash: sha256(token) },
      include: { user: true },
    });
    if (!record || record.usedAt || record.expiresAt.getTime() < Date.now()) {
      throw new AppException(
        ErrorCodes.EMAIL_VERIFICATION_INVALID,
        'Verification link is invalid or expired',
        400,
      );
    }
    const now = new Date();
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: record.userId },
        data: { emailVerifiedAt: record.user.emailVerifiedAt ?? now },
      }),
      this.prisma.emailVerificationToken.update({
        where: { id: record.id },
        data: { usedAt: now },
      }),
    ]);
    await this.audit.record({
      actorUserId: record.userId,
      action: 'auth.email_verified',
      targetType: 'user',
      targetId: record.userId,
    });
    return { ok: true };
  }

  async login(
    input: { email: string; password: string },
    meta: RequestMeta,
  ): Promise<{
    user: ReturnType<typeof publicUser>;
    workspaces: unknown[];
    session: SessionResult;
  }> {
    const email = input.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email } });
    const hashToCheck = user?.passwordHash ?? (await this.dummyHash());
    const valid = await verifyPassword(hashToCheck, input.password);
    if (!user || !valid) {
      throw new AppException(ErrorCodes.INVALID_CREDENTIALS, 'Invalid email or password', 401);
    }

    const session = await this.createSession(user.id, meta.userAgent, meta.ipHash);
    await this.audit.record({
      actorUserId: user.id,
      action: 'auth.login',
      targetType: 'user',
      targetId: user.id,
      ipHash: meta.ipHash,
      requestId: meta.requestId,
    });
    const workspaces = await this.listWorkspaces(user.id);
    return { user: publicUser(user), workspaces, session };
  }

  async createSession(
    userId: string,
    userAgent: string | null,
    ipHash: string | null,
  ): Promise<SessionResult> {
    const token = randomToken(32);
    const expiresAt = new Date(Date.now() + this.sessionTtlDays * 24 * 60 * 60 * 1000);
    const session = await this.prisma.session.create({
      data: {
        userId,
        tokenHash: sha256(token),
        expiresAt,
        userAgent: userAgent?.slice(0, 255) ?? null,
        ipHash,
      },
    });
    return { token, expiresAt, sessionId: session.id };
  }

  async logout(auth: AuthContext): Promise<void> {
    if (auth.sessionId) {
      await this.prisma.session.updateMany({
        where: { id: auth.sessionId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
  }

  async me(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new AppException(ErrorCodes.UNAUTHENTICATED, 'User not found', 401);
    return { user: publicUser(user), workspaces: await this.listWorkspaces(userId) };
  }

  async listWorkspaces(userId: string) {
    const memberships = await this.prisma.membership.findMany({
      where: { userId },
      orderBy: { createdAt: 'asc' },
      select: {
        role: true,
        workspace: {
          select: {
            id: true,
            name: true,
            slug: true,
            createdAt: true,
            _count: { select: { projects: true, memberships: true } },
          },
        },
      },
    });
    return memberships.map(({ role, workspace }) => ({
      id: workspace.id,
      name: workspace.name,
      slug: workspace.slug,
      role,
      createdAt: workspace.createdAt,
      projectCount: workspace._count.projects,
      memberCount: workspace._count.memberships,
    }));
  }

  async updateProfile(
    userId: string,
    input: { name?: string; locale?: string; timezone?: string },
  ) {
    const data: { name?: string; locale?: string; timezone?: string } = {};
    if (input.name !== undefined) data.name = input.name.trim();
    if (input.locale !== undefined) data.locale = input.locale;
    if (input.timezone !== undefined) data.timezone = input.timezone;
    const user = await this.prisma.user.update({ where: { id: userId }, data });
    return publicUser(user);
  }

  async changePassword(
    auth: AuthContext,
    input: { currentPassword: string; newPassword: string },
  ): Promise<void> {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: auth.user.id } });
    const valid = await verifyPassword(user.passwordHash, input.currentPassword);
    if (!valid) {
      throw new AppException(ErrorCodes.INVALID_CREDENTIALS, 'Current password is incorrect', 400);
    }
    if (input.currentPassword === input.newPassword) {
      throw new AppException(ErrorCodes.PASSWORD_UNCHANGED, 'New password must be different', 400);
    }
    const policyError = validatePasswordPolicy(input.newPassword);
    if (policyError) throw new AppException(ErrorCodes.WEAK_PASSWORD, policyError, 400);

    const passwordHash = await hashPassword(input.newPassword);
    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id: user.id }, data: { passwordHash } }),
      this.prisma.session.updateMany({
        where: { userId: user.id, id: { not: auth.sessionId ?? '__none__' }, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);
    await this.audit.record({
      actorUserId: user.id,
      action: 'auth.password_changed',
      targetType: 'user',
      targetId: user.id,
    });
  }

  async requestPasswordReset(
    emailInput: string,
    meta: RequestMeta,
  ): Promise<{ devToken?: string }> {
    const email = emailInput.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) return {};

    const token = randomToken(32);
    await this.prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash: sha256(token),
        expiresAt: new Date(Date.now() + 30 * 60 * 1000),
      },
    });

    await this.mail.sendPasswordReset({
      to: email,
      name: user.name,
      token,
      locale: user.locale,
    });

    const expose = this.config.get<boolean>('DEV_EXPOSE_RESET_TOKEN') === true;
    const isProduction = this.config.get<string>('NODE_ENV') === 'production';
    if (expose && !isProduction) {
      this.logger.warn(`Development password reset token for ${email}: ${token}`);
      await this.audit.record({
        actorUserId: user.id,
        action: 'auth.password_reset_requested',
        targetType: 'user',
        targetId: user.id,
        ipHash: meta.ipHash,
        requestId: meta.requestId,
      });
      return { devToken: token };
    }
    return {};
  }

  async resetPassword(token: string, password: string): Promise<void> {
    const policyError = validatePasswordPolicy(password);
    if (policyError) throw new AppException(ErrorCodes.WEAK_PASSWORD, policyError, 400);

    const record = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash: sha256(token) },
      include: { user: true },
    });
    if (!record || record.usedAt || record.expiresAt.getTime() < Date.now()) {
      throw new AppException(
        ErrorCodes.INVALID_RESET_TOKEN,
        'Reset link is invalid or expired',
        400,
      );
    }

    const passwordHash = await hashPassword(password);
    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id: record.userId }, data: { passwordHash } }),
      this.prisma.passwordResetToken.update({
        where: { id: record.id },
        data: { usedAt: new Date() },
      }),
      this.prisma.session.updateMany({
        where: { userId: record.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);
    await this.audit.record({
      actorUserId: record.userId,
      action: 'auth.password_reset',
      targetType: 'user',
      targetId: record.userId,
    });
  }

  async resolveSession(rawToken: string): Promise<AuthContext | null> {
    const tokenHash = sha256(rawToken);
    const session = await this.prisma.session.findUnique({
      where: { tokenHash },
      include: { user: true },
    });
    if (!session || session.revokedAt || session.expiresAt.getTime() < Date.now()) return null;

    const now = Date.now();
    const shouldRefresh = now - session.lastUsedAt.getTime() > 60 * 60 * 1000;
    if (shouldRefresh) {
      const expiresAt = new Date(now + this.sessionTtlDays * 24 * 60 * 60 * 1000);
      await this.prisma.session.update({
        where: { id: session.id },
        data: { lastUsedAt: new Date(now), expiresAt },
      });
    }

    return {
      user: publicUser(session.user),
      sessionId: session.id,
      sessionTokenHash: tokenHash,
    };
  }

  async resolveApiToken(rawToken: string): Promise<AuthContext | null> {
    if (!rawToken.startsWith('abh_')) return null;
    const tokenHash = sha256(rawToken);
    const token = await this.prisma.apiToken.findUnique({
      where: { tokenHash },
      include: { createdBy: true },
    });
    if (!token || token.revokedAt) return null;
    if (token.expiresAt.getTime() < Date.now()) {
      throw new AppException(ErrorCodes.TOKEN_EXPIRED, 'API token expired', 401);
    }
    await this.prisma.apiToken.update({
      where: { id: token.id },
      data: { lastUsedAt: new Date() },
    });
    return {
      user: publicUser(token.createdBy),
      apiTokenId: token.id,
      tokenWorkspaceId: token.workspaceId,
      tokenScopes: token.scopes,
    };
  }

  async listAudit(workspaceId: string, limit: number, cursor?: string) {
    return this.audit.list(workspaceId, limit, cursor);
  }

  private slugFromEmail(email: string): string {
    const local = email.split('@')[0] ?? 'workspace';
    const base = local
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 32);
    return base || 'workspace';
  }

  private async uniqueWorkspaceSlug(tx: Prisma.TransactionClient, base: string): Promise<string> {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const candidate =
        attempt === 0
          ? base
          : `${base}-${randomToken(3)
              .toLowerCase()
              .replace(/[^a-z0-9]/g, '')
              .slice(0, 5)}`;
      const exists = await tx.workspace.findUnique({
        where: { slug: candidate },
        select: { id: true },
      });
      if (!exists) return candidate;
    }
    return `ws-${randomToken(6)
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '')}`;
  }
}

export { publicUser };
