import type { Invitation, Member } from '@abarhost/contracts';
import { serverApi } from '@/lib/api';
import { canManageMembers, getWorkspaceContext } from '@/lib/session';
import { TeamView } from '@/components/team-view';

export default async function TeamPage({
  searchParams,
}: {
  searchParams: Promise<{ invite?: string }>;
}) {
  const params = await searchParams;
  const { me, workspace } = await getWorkspaceContext();
  const api = await serverApi();
  const manageable = canManageMembers(workspace.role);

  const members = await api.get<{ items: Member[] }>(`/workspaces/${workspace.id}/members`);
  const invitations = manageable
    ? await api.get<{ items: Invitation[] }>(`/workspaces/${workspace.id}/invitations`)
    : { items: [] };

  return (
    <TeamView
      members={members.items}
      invitations={invitations.items}
      role={workspace.role}
      meUserId={me.user.id}
      workspaceId={workspace.id}
      initialInviteOpen={manageable && params.invite === '1'}
    />
  );
}
