import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { AppException, ErrorCodes } from './app-exception';

@Injectable()
export class PlatformAdminGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    if (!request.auth) {
      throw new AppException(ErrorCodes.UNAUTHENTICATED, 'Authentication required', 401);
    }
    if (!request.auth.user.isPlatformAdmin) {
      throw new AppException(ErrorCodes.ADMIN_REQUIRED, 'Platform admin access required', 403);
    }
    return true;
  }
}
