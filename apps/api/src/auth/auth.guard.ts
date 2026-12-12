import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { AuthService } from './auth.service';
import { AppException, ErrorCodes } from '../common/app-exception';
import { IS_PUBLIC_KEY } from '../common/decorators/public.decorator';

export const SESSION_COOKIE = 'abarhost_session';

function extractBearer(request: Request): string | null {
  const header = request.headers.authorization;
  if (!header?.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  return token.length > 0 ? token : null;
}

function extractCookieToken(request: Request, cookieName: string): string | null {
  const cookies = (request as Request & { cookies?: Record<string, string> }).cookies;
  return cookies?.[cookieName] ?? null;
}

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly authService: AuthService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<Request>();
    const bearer = extractBearer(request);

    if (bearer) {
      const auth = await this.authService.resolveApiToken(bearer);
      if (!auth) throw new AppException(ErrorCodes.UNAUTHENTICATED, 'Invalid API token', 401);
      const unsafe = !['GET', 'HEAD', 'OPTIONS'].includes(request.method);
      const scopes = auth.tokenScopes ?? [];
      if (unsafe && !scopes.includes('write')) {
        throw new AppException(
          ErrorCodes.TOKEN_SCOPE_DENIED,
          'Token does not grant write access',
          403,
        );
      }
      if (!unsafe && !scopes.includes('read') && !scopes.includes('write')) {
        throw new AppException(
          ErrorCodes.TOKEN_SCOPE_DENIED,
          'Token does not grant read access',
          403,
        );
      }
      request.auth = auth;
      return true;
    }

    const cookieName = process.env.SESSION_COOKIE_NAME ?? SESSION_COOKIE;
    const sessionToken = extractCookieToken(request, cookieName);
    if (!sessionToken) {
      throw new AppException(ErrorCodes.UNAUTHENTICATED, 'Authentication required', 401);
    }
    const auth = await this.authService.resolveSession(sessionToken);
    if (!auth) {
      throw new AppException(ErrorCodes.SESSION_EXPIRED, 'Session expired, sign in again', 401);
    }
    request.auth = auth;
    return true;
  }
}
