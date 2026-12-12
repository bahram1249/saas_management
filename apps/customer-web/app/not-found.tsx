import Link from 'next/link';
import { getDictionary } from '@abarhost/localization';
import { getLocale } from '@/lib/cookies';

export default async function NotFound() {
  const locale = await getLocale();
  const dictionary = getDictionary(locale);
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 px-6 text-center">
      <p className="font-mono text-4xl font-semibold text-ink-faint" dir="ltr">
        404
      </p>
      <div className="space-y-1">
        <h1 className="text-lg font-semibold text-ink">{dictionary['common.notFound']}</h1>
        <p className="max-w-md text-sm leading-6 text-ink-muted">
          {dictionary['common.notFoundDesc']}
        </p>
      </div>
      <Link
        href="/dashboard"
        className="rounded-md bg-accent px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/50"
      >
        {dictionary['common.goDashboard']}
      </Link>
    </div>
  );
}
