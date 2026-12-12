import type { ProjectSummary } from '@abarhost/contracts';
import { serverApi } from '@/lib/api';
import { getWorkspaceContext } from '@/lib/session';
import { ProjectsView } from '@/components/projects-view';

export default async function ProjectsPage({
  searchParams,
}: {
  searchParams: Promise<{ new?: string }>;
}) {
  const params = await searchParams;
  const { workspace } = await getWorkspaceContext();
  const api = await serverApi();
  const response = await api.get<{ items: ProjectSummary[] }>(
    `/workspaces/${workspace.id}/projects`,
  );

  return (
    <ProjectsView
      projects={response.items}
      role={workspace.role}
      workspaceId={workspace.id}
      initialOpen={params.new === '1'}
    />
  );
}
