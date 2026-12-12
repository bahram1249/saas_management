import Link from 'next/link';
import { Alert } from '@abarhost/ui';
import { getDictionary } from '@abarhost/localization';
import { getLocale } from '@/lib/cookies';
import { VerifyEmailView } from '@/components/verify-email-view';

export const metadata = { title: 'تأیید ایمیل' };

export default async function VerifyEmailPage({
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
        <Alert variant="danger">{dictionary['verifyEmail.invalid']}</Alert>
        <Link
          href="/login"
          className="mt-4 block text-center text-xs font-medium text-accent hover:underline"
        >
          {dictionary['verifyEmail.goLogin']}
        </Link>
      </div>
    );
  }

  return <VerifyEmailView token={params.token} />;
}
