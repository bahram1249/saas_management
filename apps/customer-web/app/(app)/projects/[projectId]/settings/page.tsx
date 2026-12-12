import { notFound } from 'next/navigation';
import { ApiError } from '@abarhost/api-client';
import type { ProjectDetail } from '@abarhost/contracts';
import { serverApi } from '@/lib/api';
import { getWorkspaceContext } from '@/lib/session';
import { ProjectSettingsView } from '@/components/project-settings-view';

export default async function ProjectSettingsPage({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const { projectId } = await params;
  const { workspace } = await getWorkspaceContext();
  const api = await serverApi();

  try {
    const project = await api.get<ProjectDetail>(
      `/workspaces/${workspace.id}/projects/${projectId}`,
    );
    return (
      <ProjectSettingsView project={project} role={workspace.role} workspaceId={workspace.id} />
    );
  } catch (error) {
    if (error instanceof ApiError && (error.status === 404 || error.status === 403)) notFound();
    throw error;
  }
}
