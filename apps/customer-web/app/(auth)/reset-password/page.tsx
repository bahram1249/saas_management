import Link from 'next/link';
import { Alert } from '@abarhost/ui';
import { getDictionary } from '@abarhost/localization';
import { getLocale } from '@/lib/cookies';
import { ResetPasswordForm } from '@/components/auth-forms';

export const metadata = { title: 'گذرواژه جدید' };

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const params = await searchParams;
  const locale = await getLocale();
  const dictionary = getDictionary(locale);

  if (!params.token) {
    return (
      <div className="rounded-2xl border border-line bg-surface p-6 shadow-sm">
        <Alert variant="danger">{dictionary['auth.reset.invalid']}</Alert>
        <Link
          href="/forgot-password"
          className="mt-4 block text-center text-xs font-medium text-accent hover:underline"
        >
          {dictionary['auth.forgot.submit']}
        </Link>
      </div>
    );
  }

  return <ResetPasswordForm token={params.token} />;
}
