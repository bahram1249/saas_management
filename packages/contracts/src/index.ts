export type WorkspaceRole = 'OWNER' | 'ADMIN' | 'DEVELOPER' | 'VIEWER';
export type EnvironmentKind = 'PRODUCTION' | 'STAGING' | 'DEVELOPMENT';
export type Locale = 'fa' | 'en';

export interface User {
  id: string;
  email: string;
  name: string;
  locale: Locale | string;
  timezone: string;
  isPlatformAdmin: boolean;
  emailVerified: boolean;
  emailVerifiedAt: string | null;
  createdAt: string;
}

export interface WorkspaceSummary {
  id: string;
  name: string;
  slug: string;
  role: WorkspaceRole;
  createdAt: string;
  projectCount: number;
  memberCount: number;
  serviceCount?: number;
}

export interface MeResponse {
  user: User;
  workspaces: WorkspaceSummary[];
}

export interface Environment {
  id: string;
  name: string;
  slug: string;
  kind: EnvironmentKind;
  createdAt: string;
  serviceCount: number;
}

export interface ProjectSummary {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  createdAt: string;
  updatedAt: string;
  environmentCount: number;
  serviceCount: number;
  environments: Array<Pick<Environment, 'id' | 'name' | 'slug' | 'kind'>>;
}

export interface ProjectDetail {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  createdAt: string;
  updatedAt: string;
  serviceCount: number;
  environments: Environment[];
}

export interface WorkspaceDetail {
  id: string;
  name: string;
  slug: string;
  role: WorkspaceRole;
  createdAt: string;
  projectCount: number;
  memberCount: number;
  serviceCount: number;
}

export interface Member {
  id: string;
  role: WorkspaceRole;
  createdAt: string;
  user: { id: string; name: string; email: string; locale: string };
}

export interface Invitation {
  id: string;
  email: string;
  role: WorkspaceRole;
  expiresAt: string;
  createdAt: string;
  acceptToken?: string;
  invitedBy?: { name: string };
}

export interface InvitationPreview {
  workspaceName: string;
  workspaceSlug: string;
  invitedByName: string;
  email: string;
  role: WorkspaceRole;
  expiresAt: string;
}

export interface ApiToken {
  id: string;
  name: string;
  prefix: string;
  scopes: string[];
  expiresAt: string;
  lastUsedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
  createdBy?: { id: string; name: string; email: string };
  token?: string;
}

export interface AuditEvent {
  id: string;
  action: string;
  targetType: string;
  targetId: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
  actor: { id: string; name: string; email: string } | null;
}

export interface AdminOverview {
  counts: {
    users: number;
    workspaces: number;
    projects: number;
    services: number;
    deployments: number;
  };
  recentAudit: Array<{
    id: string;
    action: string;
    targetType: string;
    createdAt: string;
    workspace: { name: string } | null;
    actor: { name: string } | null;
  }>;
}

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    details?: Array<{ field?: string; code: string; message?: string }>;
    requestId: string;
  };
}

export * from './server';
