import { WorkspaceRole } from '@prisma/client';

const rank: Record<WorkspaceRole, number> = {
  VIEWER: 1,
  DEVELOPER: 2,
  ADMIN: 3,
  OWNER: 4,
};

export function hasMinRole(actual: WorkspaceRole, required: WorkspaceRole): boolean {
  return rank[actual] >= rank[required];
}

export function canManageMembers(role: WorkspaceRole): boolean {
  return hasMinRole(role, 'ADMIN');
}

export function canManageBilling(role: WorkspaceRole): boolean {
  return hasMinRole(role, 'ADMIN');
}

export function canDeploy(role: WorkspaceRole): boolean {
  return hasMinRole(role, 'DEVELOPER');
}

export function roleRank(role: WorkspaceRole): number {
  return rank[role];
}
