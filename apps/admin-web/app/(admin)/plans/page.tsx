import { PageHeader } from '@abarhost/ui';
import { getDictionary, isLocale } from '@abarhost/localization';
import { serverApi } from '@/lib/api';
import { getLocale } from '@/lib/cookies';
import { requireAdmin } from '@/lib/session';
import { PlansView, type AdminPlan } from '@/components/plans-view';

export default async function AdminPlansPage() {
  await requireAdmin();
  const locale = await getLocale();
  const dictionary = getDictionary(isLocale(locale) ? locale : 'fa');
  const api = await serverApi();
  const plans = await api.get<{ items: AdminPlan[] }>('/admin/plans');
  return (
    <div className="space-y-6">
      <PageHeader
        title={dictionary['adminPlans.title']}
        description={dictionary['adminPlans.subtitle']}
      />
      <PlansView initial={plans.items} />
    </div>
  );
}
