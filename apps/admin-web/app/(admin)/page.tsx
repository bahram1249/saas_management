import { Activity, Boxes, FolderKanban, ServerCog, Users } from 'lucide-react';
import type { AdminOverview } from '@abarhost/contracts';
import {
  Badge,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  PageHeader,
  StatCard,
} from '@abarhost/ui';
import {
  formatDate,
  formatRelativeTime,
  getDictionary,
  type Dictionary,
} from '@abarhost/localization';
import { serverApi } from '@/lib/api';
import { getLocale } from '@/lib/cookies';
import { requireAdmin } from '@/lib/session';

interface AdminUser {
  id: string;
  name: string;
  email: string;
  locale: string;
  isPlatformAdmin: boolean;
  createdAt: string;
  workspaceCount: number;
}

function actionLabel(dictionary: Dictionary, action: string): string {
  return (
    (dictionary as Record<string, string>)[`activity.${action}`] ?? dictionary['activity.unknown']
  );
}

export default async function AdminOverviewPage() {
  await requireAdmin();
  const locale = await getLocale();
  const dictionary = getDictionary(locale);
  const api = await serverApi();

  const [overview, users] = await Promise.all([
    api.get<AdminOverview>('/admin/overview'),
    api.get<{ items: AdminUser[] }>('/admin/users'),
  ]);
  const { counts } = overview;

  return (
    <div className="space-y-6">
      <PageHeader title={dictionary['admin.title']} description={dictionary['admin.subtitle']} />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard label={dictionary['admin.stat.users']} value={counts.users} icon={Users} />
        <StatCard
          label={dictionary['admin.stat.workspaces']}
          value={counts.workspaces}
          icon={Boxes}
          tone="info"
        />
        <StatCard
          label={dictionary['admin.stat.projects']}
          value={counts.projects}
          icon={FolderKanban}
          tone="success"
        />
        <StatCard
          label={dictionary['admin.stat.services']}
          value={counts.services}
          icon={ServerCog}
          tone="warning"
        />
        <StatCard
          label={dictionary['admin.stat.deployments']}
          value={counts.deployments}
          icon={Activity}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>{dictionary['admin.users']}</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            {users.items.length === 0 ? (
              <div className="p-5">
                <EmptyState icon={Users} title={dictionary['common.empty']} />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-start text-sm">
                  <thead>
                    <tr className="border-b border-line text-xs text-ink-muted">
                      <th className="px-5 py-2.5 text-start font-medium">
                        {dictionary['common.name']}
                      </th>
                      <th className="px-5 py-2.5 text-start font-medium">
                        {dictionary['common.email']}
                      </th>
                      <th className="px-5 py-2.5 text-start font-medium">
                        {dictionary['common.workspaces']}
                      </th>
                      <th className="px-5 py-2.5 text-start font-medium">
                        {dictionary['common.created']}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {users.items.map((user) => (
                      <tr key={user.id} className="border-b border-line/60 last:border-0">
                        <td className="px-5 py-3">
                          <span className="flex flex-wrap items-center gap-1.5 font-medium text-ink">
                            {user.name}
                            {user.isPlatformAdmin ? (
                              <Badge tone="accent">{dictionary['admin.platformAdmin']}</Badge>
                            ) : null}
                          </span>
                        </td>
                        <td className="px-5 py-3">
                          <bdi dir="ltr" className="font-mono text-xs text-ink-soft">
                            {user.email}
                          </bdi>
                        </td>
                        <td className="px-5 py-3 text-xs text-ink-soft">
                          {dictionary['admin.workspaceCount'].replace(
                            '{count}',
                            String(user.workspaceCount),
                          )}
                        </td>
                        <td className="px-5 py-3 text-xs text-ink-muted">
                          {formatDate(user.createdAt, locale)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{dictionary['admin.recentAudit']}</CardTitle>
          </CardHeader>
          <CardContent>
            {overview.recentAudit.length === 0 ? (
              <EmptyState
                icon={Activity}
                title={dictionary['admin.noAudit']}
                className="border-0 bg-transparent px-0 py-6"
              />
            ) : (
              <ol className="relative space-y-4 before:absolute before:inset-y-1 before:start-[5px] before:w-px before:bg-line">
                {overview.recentAudit.map((event) => (
                  <li key={event.id} className="relative ps-5">
                    <span className="absolute inset-y-1.5 start-0 size-2.5 rounded-full border-2 border-surface bg-accent/60" />
                    <p className="text-xs font-medium leading-5 text-ink">
                      {actionLabel(dictionary, event.action)}
                    </p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-1 text-[11px] text-ink-muted">
                      {event.workspace?.name ? <span>{event.workspace.name}</span> : null}
                      {event.actor?.name ? (
                        <>
                          <span aria-hidden>·</span>
                          <span>{event.actor.name}</span>
                        </>
                      ) : null}
                      <span aria-hidden>·</span>
                      <span>{formatRelativeTime(event.createdAt, locale)}</span>
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
