import { notFound } from 'next/navigation';
import { ApiError } from '@abarhost/api-client';
import type { ServiceSummary } from '@abarhost/contracts';
import { serverApi } from '@/lib/api';
import { getWorkspaceContext } from '@/lib/session';
import { ServiceDetailView } from '@/components/service-detail-view';

export default async function ServiceDetailPage({
  params,
}: {
  params: Promise<{ projectId: string; serviceId: string }>;
}) {
  const { projectId, serviceId } = await params;
  const { workspace } = await getWorkspaceContext();
  const api = await serverApi();
  try {
    const service = await api.get<ServiceSummary>(
      `/workspaces/${workspace.id}/projects/${projectId}/services/${serviceId}`,
    );
    return (
      <ServiceDetailView
        service={service}
        projectId={projectId}
        workspaceId={workspace.id}
        role={workspace.role}
      />
    );
  } catch (error) {
    if (error instanceof ApiError && (error.status === 404 || error.status === 403)) notFound();
    throw error;
  }
}
