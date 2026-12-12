import Link from 'next/link';
import { Activity, ArrowUpRight, FolderKanban, Layers, Plus, Users } from 'lucide-react';
import type { AuditEvent, ProjectSummary } from '@abarhost/contracts';
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  PageHeader,
  StatCard,
  StatusPill,
} from '@abarhost/ui';
import {
  formatRelativeTime,
  getDictionary,
  isLocale,
  type Dictionary,
} from '@abarhost/localization';
import { serverApi } from '@/lib/api';
import { canManageMembers, getWorkspaceContext } from '@/lib/session';
import { EmailVerificationBanner } from '@/components/email-verification-banner';

function actionLabel(dictionary: Dictionary, action: string): string {
  return (
    (dictionary as Record<string, string>)[`activity.${action}`] ?? dictionary['activity.unknown']
  );
}

export default async function DashboardPage() {
  const { me, workspace } = await getWorkspaceContext();
  const locale = isLocale(me.user.locale) ? me.user.locale : 'fa';
  const dictionary = getDictionary(locale);
  const api = await serverApi();

  const [projectsResponse, auditResponse] = await Promise.all([
    api.get<{ items: ProjectSummary[] }>(`/workspaces/${workspace.id}/projects`),
    api.get<{ items: AuditEvent[] }>(`/workspaces/${workspace.id}/audit?limit=6`),
  ]);

  const projects = projectsResponse.items;
  const activity = auditResponse.items;
  const serviceCount = projects.reduce((total, project) => total + project.serviceCount, 0);
  const canInvite = canManageMembers(workspace.role);

  return (
    <div className="space-y-6">
      <PageHeader
        title={dictionary['dashboard.greeting'].replace('{name}', me.user.name)}
        description={dictionary['dashboard.subtitle'].replace('{workspace}', workspace.name)}
        actions={
          <>
            <Link href="/projects?new=1">
              <Button>
                <Plus />
                {dictionary['projects.new']}
              </Button>
            </Link>
            {canInvite ? (
              <Link href="/team?invite=1">
                <Button variant="secondary">
                  <Users />
                  {dictionary['team.invite']}
                </Button>
              </Link>
            ) : null}
          </>
        }
      />

      {!me.user.emailVerified ? <EmailVerificationBanner email={me.user.email} /> : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label={dictionary['dashboard.stat.projects']}
          value={projects.length}
          icon={FolderKanban}
        />
        <StatCard
          label={dictionary['dashboard.stat.services']}
          value={serviceCount}
          icon={Layers}
          tone="info"
        />
        <StatCard
          label={dictionary['dashboard.stat.members']}
          value={workspace.memberCount}
          icon={Users}
          tone="success"
        />
        <StatCard
          label={dictionary['dashboard.stat.activity']}
          value={activity.length}
          icon={Activity}
          tone="warning"
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle>{dictionary['dashboard.recentProjects']}</CardTitle>
            <Link
              href="/projects"
              className="inline-flex items-center gap-1 rounded-sm text-xs font-medium text-accent hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/50"
            >
              {dictionary['common.viewAll']}
              <ArrowUpRight className="size-3.5 rtl:-scale-x-100" />
            </Link>
          </CardHeader>
          <CardContent>
            {projects.length === 0 ? (
              <EmptyState
                icon={FolderKanban}
                title={dictionary['dashboard.noProjects']}
                description={dictionary['dashboard.noProjectsDesc']}
                action={
                  <Link href="/projects?new=1">
                    <Button size="sm">
                      <Plus />
                      {dictionary['dashboard.noProjectsCta']}
                    </Button>
                  </Link>
                }
              />
            ) : (
              <div className="divide-y divide-line">
                {projects.slice(0, 5).map((project) => (
                  <Link
                    key={project.id}
                    href={`/projects/${project.id}`}
                    className="group flex items-center gap-4 py-3 first:pt-0 last:pb-0 focus-visible:outline-none"
                  >
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-surface-2 text-ink-muted transition-colors group-hover:bg-accent-soft group-hover:text-accent-ink">
                      <FolderKanban className="size-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-ink group-hover:text-accent-ink">
                        {project.name}
                      </p>
                      <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-ink-muted">
                        {project.environments.map((environment) => (
                          <StatusPill
                            key={environment.id}
                            status={environment.kind}
                            label={
                              dictionary[
                                `projects.kind.${environment.kind.toLowerCase()}` as keyof Dictionary
                              ]
                            }
                          />
                        ))}
                        <span>
                          {dictionary['projects.serviceCount'].replace(
                            '{count}',
                            String(project.serviceCount),
                          )}
                        </span>
                      </p>
                    </div>
                    <span className="hidden text-xs text-ink-faint sm:block">
                      {formatRelativeTime(project.updatedAt, locale)}
                    </span>
                    <ArrowUpRight className="size-4 text-ink-faint transition-colors group-hover:text-accent rtl:-scale-x-100" />
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{dictionary['dashboard.recentActivity']}</CardTitle>
          </CardHeader>
          <CardContent>
            {activity.length === 0 ? (
              <EmptyState
                icon={Activity}
                title={dictionary['dashboard.noActivity']}
                description={dictionary['dashboard.noActivityDesc']}
                className="border-0 bg-transparent px-0 py-6"
              />
            ) : (
              <ol className="relative space-y-4 before:absolute before:inset-y-1 before:start-[5px] before:w-px before:bg-line">
                {activity.map((event) => (
                  <li key={event.id} className="relative ps-5">
                    <span className="absolute inset-y-1.5 start-0 size-2.5 rounded-full border-2 border-surface bg-accent/60" />
                    <p className="text-xs font-medium leading-5 text-ink">
                      {actionLabel(dictionary, event.action)}
                    </p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-1 text-[11px] text-ink-muted">
                      {event.actor?.name ? <span>{event.actor.name}</span> : null}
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

      <Card>
        <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 flex size-8 items-center justify-center rounded-lg bg-success-soft text-success-ink">
              <Activity className="size-4" />
            </span>
            <div>
              <p className="text-sm font-medium text-ink">{dictionary['dashboard.statusOk']}</p>
              <p className="mt-0.5 text-xs leading-5 text-ink-muted">
                {dictionary['dashboard.statusOkDesc']}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {canInvite ? (
              <Link href="/team?invite=1">
                <Button size="sm" variant="ghost">
                  {dictionary['dashboard.quick.invite']}
                </Button>
              </Link>
            ) : null}
            {canManageMembers(workspace.role) ? (
              <Link href="/tokens?new=1">
                <Button size="sm" variant="ghost">
                  {dictionary['dashboard.quick.tokens']}
                </Button>
              </Link>
            ) : null}
            <Link href="/settings">
              <Button size="sm" variant="ghost">
                {dictionary['dashboard.quick.settings']}
              </Button>
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
