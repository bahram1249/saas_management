import { redirect } from 'next/navigation';
import { getMe } from './api';

export async function requireAdmin() {
  const me = await getMe();
  if (!me) redirect('/login');
  if (!me.user.isPlatformAdmin) redirect('/login?denied=1');
  return me;
}
