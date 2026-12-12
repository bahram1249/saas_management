import type { ApiToken } from '@abarhost/contracts';
import { serverApi } from '@/lib/api';
import { canManageMembers, getWorkspaceContext } from '@/lib/session';
import { TokensView } from '@/components/tokens-view';

export default async function TokensPage({
  searchParams,
}: {
  searchParams: Promise<{ new?: string }>;
}) {
  const params = await searchParams;
  const { workspace } = await getWorkspaceContext();
  const allowed = canManageMembers(workspace.role);
  const api = await serverApi();
  const tokens = allowed
    ? await api.get<{ items: ApiToken[] }>(`/workspaces/${workspace.id}/tokens`)
    : { items: [] };

  return (
    <TokensView
      tokens={tokens.items}
      role={workspace.role}
      workspaceId={workspace.id}
      initialOpen={params.new === '1'}
    />
  );
}
