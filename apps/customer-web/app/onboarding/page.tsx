import { redirect } from 'next/navigation';
import { requireSession } from '@/lib/session';
import { OnboardingView } from '@/components/onboarding-view';

export default async function OnboardingPage() {
  const me = await requireSession();
  if (me.workspaces.length > 0) redirect('/dashboard');
  return <OnboardingView userName={me.user.name} />;
}
