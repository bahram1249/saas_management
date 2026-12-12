import type { WorkspaceRole } from '@prisma/client';

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
  locale: string;
  timezone: string;
  isPlatformAdmin: boolean;
}

export interface AuthContext {
  user: AuthenticatedUser;
  sessionId?: string;
  apiTokenId?: string;
  tokenWorkspaceId?: string;
  tokenScopes?: string[];
  sessionTokenHash?: string;
}

export interface WorkspaceContext {
  id: string;
  role: WorkspaceRole;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      auth?: AuthContext;
      workspace?: WorkspaceContext;
    }
  }
}
