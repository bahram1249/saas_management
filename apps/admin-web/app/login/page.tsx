import { redirect } from 'next/navigation';
import { getMe } from '@/lib/api';
import { AdminLoginForm } from '@/components/login-form';

export default async function AdminLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ denied?: string }>;
}) {
  const params = await searchParams;
  const me = await getMe();
  if (me?.user.isPlatformAdmin) redirect('/');
  return <AdminLoginForm denied={params.denied === '1'} />;
}
