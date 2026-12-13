import { getDictionary, isLocale } from '@abarhost/localization';
import { PageHeader } from '@abarhost/ui';
import { getWorkspaceContext } from '@/lib/session';
import { serverApi } from '@/lib/api';
import { NotificationsView } from '@/components/notifications-view';

export const metadata = { title: 'اعلان‌ها' };

export default async function NotificationsPage() {
  const { me, workspace } = await getWorkspaceContext();
  const locale = isLocale(me.user.locale) ? me.user.locale : 'fa';
  const dictionary = getDictionary(locale);
  const api = await serverApi();
  const data = await api.get<{
    items: Array<{
      id: string;
      type: string;
      titleKey: string;
      bodyKey: string;
      metadata: Record<string, unknown>;
      readAt: string | null;
      createdAt: string;
    }>;
    unread: number;
  }>(`/workspaces/${workspace.id}/notifications`);

  return (
    <div className="space-y-6">
      <PageHeader
        title={dictionary['notifications.title']}
        description={dictionary['notifications.subtitle']}
      />
      <NotificationsView workspaceId={workspace.id} initial={data} />
    </div>
  );
}
