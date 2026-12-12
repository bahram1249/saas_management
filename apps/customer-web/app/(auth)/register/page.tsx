import { redirect } from 'next/navigation';
import { getMe } from '@/lib/api';
import { RegisterForm } from '@/components/auth-forms';

export const metadata = { title: 'ساخت حساب' };

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const params = await searchParams;
  const next =
    params.next?.startsWith('/') && !params.next.startsWith('//') ? params.next : undefined;
  const me = await getMe();
  if (me && !next) redirect('/dashboard');
  return <RegisterForm next={next} />;
}
