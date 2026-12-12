import { getWorkspaceContext } from '@/lib/session';
import { SettingsView } from '@/components/settings-view';

export default async function SettingsPage() {
  const { me, workspace } = await getWorkspaceContext();
  return <SettingsView me={me} workspace={workspace} />;
}
