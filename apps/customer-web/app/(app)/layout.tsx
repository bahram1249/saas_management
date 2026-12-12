import { AppShell } from '@/components/app-shell';
import { getWorkspaceContext } from '@/lib/session';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { me, workspace } = await getWorkspaceContext();
  return (
    <AppShell me={me} workspace={workspace}>
      {children}
    </AppShell>
  );
}
