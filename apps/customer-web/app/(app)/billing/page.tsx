import { getDictionary, isLocale } from '@abarhost/localization';
import { PageHeader } from '@abarhost/ui';
import { getWorkspaceContext } from '@/lib/session';
import { serverApi } from '@/lib/api';
import { BillingView, type BillingSummary } from '@/components/billing-view';

export const metadata = { title: 'صورتحساب' };

export default async function BillingPage() {
  const { me, workspace } = await getWorkspaceContext();
  const locale = isLocale(me.user.locale) ? me.user.locale : 'fa';
  const dictionary = getDictionary(locale);
  const api = await serverApi();
  const summary = await api.get<BillingSummary>(`/workspaces/${workspace.id}/billing`);

  return (
    <div className="space-y-6">
      <PageHeader
        title={dictionary['billing.title']}
        description={dictionary['billing.subtitle']}
      />
      <BillingView workspaceId={workspace.id} initial={summary} role={workspace.role} />
    </div>
  );
}
