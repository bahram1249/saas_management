import { redirect } from 'next/navigation';
import { getMe } from '@/lib/api';

export default async function HomePage() {
  const me = await getMe();
  redirect(me ? '/dashboard' : '/login');
}
