import { notFound } from 'next/navigation';
import { ApiError } from '@abarhost/api-client';
import type { ProjectDetail, ServiceSummary } from '@abarhost/contracts';
import { serverApi } from '@/lib/api';
import { getWorkspaceContext } from '@/lib/session';
import { ProjectView } from '@/components/project-view';

export default async function ProjectPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  const { workspace } = await getWorkspaceContext();
  const api = await serverApi();

  try {
    const [project, services] = await Promise.all([
      api.get<ProjectDetail>(`/workspaces/${workspace.id}/projects/${projectId}`),
      api.get<{ items: ServiceSummary[] }>(
        `/workspaces/${workspace.id}/projects/${projectId}/services`,
      ),
    ]);
    return (
      <ProjectView
        project={project}
        services={services.items}
        role={workspace.role}
        workspaceId={workspace.id}
      />
    );
  } catch (error) {
    if (error instanceof ApiError && (error.status === 404 || error.status === 403)) notFound();
    throw error;
  }
}
