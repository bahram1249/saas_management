import { redirect } from 'next/navigation';
import type { MeResponse, WorkspaceSummary } from '@abarhost/contracts';
import { getMe } from './api';
import { getWorkspaceCookie } from './cookies';

export interface WorkspaceContextValue {
  me: MeResponse;
  workspace: WorkspaceSummary;
}

export async function requireSession(): Promise<MeResponse> {
  const me = await getMe();
  if (!me) redirect('/login');
  return me;
}

export function pickWorkspace(me: MeResponse, cookieValue: string | null): WorkspaceSummary | null {
  if (cookieValue) {
    const match = me.workspaces.find((workspace) => workspace.id === cookieValue);
    if (match) return match;
  }
  return me.workspaces[0] ?? null;
}

export async function getWorkspaceContext(): Promise<WorkspaceContextValue> {
  const me = await requireSession();
  const cookieValue = await getWorkspaceCookie();
  const workspace = pickWorkspace(me, cookieValue);
  if (!workspace) redirect('/onboarding');
  return { me, workspace };
}

export const canManageMembers = (role: string) => role === 'OWNER' || role === 'ADMIN';
export const canDeploy = (role: string) =>
  role === 'OWNER' || role === 'ADMIN' || role === 'DEVELOPER';
