import { redirect } from 'next/navigation';
import { getMe } from '@/lib/api';
import { LoginForm } from '@/components/auth-forms';

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const params = await searchParams;
  const next =
    params.next?.startsWith('/') && !params.next.startsWith('//') ? params.next : undefined;
  const me = await getMe();
  if (me && !next) redirect('/dashboard');
  return <LoginForm next={next} />;
}
