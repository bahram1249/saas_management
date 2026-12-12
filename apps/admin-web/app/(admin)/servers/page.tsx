import type { InfrastructureServer, OperationSummary } from '@abarhost/contracts';
import { serverApi } from '@/lib/api';
import { requireAdmin } from '@/lib/session';
import { ServersView } from '@/components/servers-view';

export default async function ServersPage() {
  await requireAdmin();
  const api = await serverApi();
  const [servers, operations] = await Promise.all([
    api.get<{ items: InfrastructureServer[] }>('/admin/servers'),
    api.get<{ items: OperationSummary[] }>('/admin/operations'),
  ]);
  return <ServersView servers={servers.items} operations={operations.items} />;
}
