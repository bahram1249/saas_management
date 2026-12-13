import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';
import { AppException, ErrorCodes } from '../common/app-exception';
import { parseOrigins } from '../config/env';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

@Injectable()
export class CsrfGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    if (request.path.startsWith('/api/agent/') || request.path.startsWith('/agent/')) return true;
    // Internal maintenance jobs authenticate with a server-side token.
    if (request.path.startsWith('/api/internal/') || request.path.startsWith('/internal/'))
      return true;
    // Payment gateway callbacks are not browser-originated; the handler must
    // verify a signature and idempotency before mutating money.
    if (
      (request.path.startsWith('/api/payments/') || request.path.startsWith('/payments/')) &&
      request.path.endsWith('/callback')
    ) {
      return true;
    }
    if (SAFE_METHODS.has(request.method)) return true;
    if (request.headers.authorization?.startsWith('Bearer ')) return true;

    const allowed = parseOrigins(this.config.get<string>('CORS_ORIGINS') ?? '');
    const origin = request.headers.origin;
    const fetchSite = request.headers['sec-fetch-site'];

    if (origin) {
      if (!allowed.includes(origin)) {
        throw new AppException(
          ErrorCodes.CSRF_ORIGIN_REJECTED,
          'Request origin is not trusted',
          403,
        );
      }
    } else if (fetchSite) {
      if (fetchSite !== 'same-origin') {
        throw new AppException(ErrorCodes.CSRF_ORIGIN_REJECTED, 'Cross-site request rejected', 403);
      }
    } else {
      throw new AppException(ErrorCodes.CSRF_ORIGIN_REJECTED, 'Missing request origin', 403);
    }

    const contentType = request.headers['content-type'] ?? '';
    const hasBody = Number(request.headers['content-length'] ?? 0) > 0;
    if (
      hasBody &&
      !contentType.includes('application/json') &&
      !contentType.includes('multipart/form-data')
    ) {
      throw new AppException(
        ErrorCodes.CSRF_ORIGIN_REJECTED,
        'Unsupported content type for state change',
        403,
      );
    }
    return true;
  }
}
