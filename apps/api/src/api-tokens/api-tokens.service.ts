import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.module';
import { AuditService } from '../audit/audit.service';
import { AppException, ErrorCodes } from '../common/app-exception';
import { randomToken, sha256 } from '../common/security';

interface Actor {
  userId: string;
  workspaceId: string;
}

@Injectable()
export class ApiTokensService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(workspaceId: string) {
    const items = await this.prisma.apiToken.findMany({
      where: { workspaceId },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        name: true,
        prefix: true,
        scopes: true,
        expiresAt: true,
        lastUsedAt: true,
        revokedAt: true,
        createdAt: true,
        createdBy: { select: { id: true, name: true, email: true } },
      },
    });
    return { items };
  }

  async create(actor: Actor, input: { name: string; expiresInDays: number; scopes?: string[] }) {
    const prefix =
      randomToken(4)
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '')
        .slice(0, 6) || 'token';
    const secret = randomToken(32);
    const raw = `abh_${prefix}_${secret}`;
    const token = await this.prisma.apiToken.create({
      data: {
        workspaceId: actor.workspaceId,
        createdById: actor.userId,
        name: input.name,
        prefix,
        tokenHash: sha256(raw),
        scopes: input.scopes ?? ['read', 'write'],
        expiresAt: new Date(Date.now() + input.expiresInDays * 24 * 60 * 60 * 1000),
      },
      select: {
        id: true,
        name: true,
        prefix: true,
        scopes: true,
        expiresAt: true,
        createdAt: true,
      },
    });
    await this.audit.record({
      workspaceId: actor.workspaceId,
      actorUserId: actor.userId,
      action: 'api_token.created',
      targetType: 'api_token',
      targetId: token.id,
      metadata: { name: token.name, scopes: token.scopes },
    });
    return {
      ...token,
      // Shown exactly once. Only a hash is stored server-side.
      token: raw,
    };
  }

  async revoke(actor: Actor, tokenId: string) {
    const token = await this.prisma.apiToken.findFirst({
      where: { id: tokenId, workspaceId: actor.workspaceId },
      select: { id: true, name: true },
    });
    if (!token) throw new AppException(ErrorCodes.TOKEN_NOT_FOUND, 'Token not found', 404);
    await this.prisma.apiToken.update({
      where: { id: token.id },
      data: { revokedAt: new Date() },
    });
    await this.audit.record({
      workspaceId: actor.workspaceId,
      actorUserId: actor.userId,
      action: 'api_token.revoked',
      targetType: 'api_token',
      targetId: token.id,
      metadata: { name: token.name },
    });
    return { ok: true };
  }
}
