import { PageHeader } from '@abarhost/ui';
import { getDictionary, isLocale } from '@abarhost/localization';
import { serverApi } from '@/lib/api';
import { getWorkspaceContext } from '@/lib/session';
import { ManagedView, type ManagedAllocationView } from '@/components/managed-view';

export default async function ManagedPage() {
  const { me, workspace } = await getWorkspaceContext();
  const locale = isLocale(me.user.locale) ? me.user.locale : 'fa';
  const dictionary = getDictionary(locale);
  const api = await serverApi();
  const allocations = await api.get<{ items: ManagedAllocationView[] }>(
    `/workspaces/${workspace.id}/managed-allocations`,
  );
  return (
    <div className="space-y-6">
      <PageHeader
        title={dictionary['managed.title']}
        description={dictionary['managed.subtitle']}
      />
      <ManagedView workspaceId={workspace.id} initial={allocations.items} />
    </div>
  );
}
