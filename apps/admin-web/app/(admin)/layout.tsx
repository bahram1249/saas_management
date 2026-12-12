import { requireAdmin } from '@/lib/session';
import { AdminShell } from '@/components/admin-shell';

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const me = await requireAdmin();
  return <AdminShell me={me}>{children}</AdminShell>;
}
