import { SetMetadata } from '@nestjs/common';
import type { WorkspaceRole } from '@prisma/client';
import type { Request } from 'express';

export const MIN_ROLE_KEY = 'minWorkspaceRole';
export const MinRole = (role: WorkspaceRole) => SetMetadata(MIN_ROLE_KEY, role);

export function clientIp(request: Request): string | null {
  const forwarded = request.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length > 0) {
    return forwarded.split(',')[0]?.trim() ?? null;
  }
  return request.ip ?? null;
}
