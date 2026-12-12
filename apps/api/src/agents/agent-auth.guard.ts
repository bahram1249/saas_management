import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.module';
import { AppException, ErrorCodes } from '../common/app-exception';
import { sha256 } from '../common/security';

const MAX_SKEW_MS = 5 * 60 * 1000;
const NONCE_TTL_MS = 10 * 60 * 1000;

function headerValue(request: Request, name: string): string | null {
  const raw = request.headers[name];
  if (Array.isArray(raw)) return raw[0] ?? null;
  return raw ?? null;
}

@Injectable()
export class AgentAuthGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    const authorization = request.headers.authorization;
    if (!authorization?.startsWith('Bearer ')) {
      throw new AppException(ErrorCodes.AGENT_UNAUTHORIZED, 'Agent credential required', 401);
    }
    const credential = authorization.slice('Bearer '.length).trim();
    if (!credential.startsWith('abha_')) {
      throw new AppException(ErrorCodes.AGENT_UNAUTHORIZED, 'Invalid agent credential', 401);
    }

    const agent = await this.prisma.serverAgent.findUnique({
      where: { credentialHash: sha256(credential) },
      select: { id: true, serverId: true, revokedAt: true, server: { select: { id: true } } },
    });
    if (!agent || agent.revokedAt) {
      throw new AppException(
        ErrorCodes.AGENT_UNAUTHORIZED,
        'Invalid or revoked agent credential',
        401,
      );
    }

    const timestampRaw = headerValue(request, 'x-agent-timestamp');
    const nonce = headerValue(request, 'x-agent-nonce');
    const timestamp = Number(timestampRaw);
    if (
      !timestampRaw ||
      !Number.isFinite(timestamp) ||
      Math.abs(Date.now() - timestamp) > MAX_SKEW_MS
    ) {
      throw new AppException(
        ErrorCodes.AGENT_TIMESTAMP_INVALID,
        'Agent timestamp is missing or outside the allowed window',
        401,
      );
    }
    if (!nonce || !/^[A-Za-z0-9_-]{8,128}$/.test(nonce)) {
      throw new AppException(
        ErrorCodes.AGENT_UNAUTHORIZED,
        'Agent nonce is missing or invalid',
        401,
      );
    }

    try {
      await this.prisma.agentNonce.create({
        data: {
          agentId: agent.id,
          nonce,
          expiresAt: new Date(Date.now() + NONCE_TTL_MS),
        },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new AppException(ErrorCodes.AGENT_NONCE_REPLAYED, 'Replayed agent request', 409);
      }
      throw error;
    }

    if (Math.random() < 0.02) {
      void this.prisma.agentNonce
        .deleteMany({ where: { expiresAt: { lt: new Date() } } })
        .catch(() => undefined);
    }

    request.agentContext = { agentId: agent.id, serverId: agent.serverId };
    return true;
  }
}
