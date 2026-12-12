import Link from 'next/link';
import { Brand } from '@abarhost/ui';
import { getDictionary } from '@abarhost/localization';
import { getLocale } from '@/lib/cookies';

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const locale = await getLocale();
  const dictionary = getDictionary(locale);

  return (
    <div className="auth-surface min-h-dvh">
      <div className="mx-auto grid min-h-dvh w-full max-w-6xl items-center gap-12 px-4 py-10 sm:px-6 lg:grid-cols-[1.05fr_1fr] lg:px-8">
        <section className="hidden flex-col gap-8 lg:flex">
          <Brand name={dictionary['common.appName']} tagline={dictionary['common.tagline']} />
          <div className="space-y-4">
            <h1 className="max-w-md text-3xl font-semibold leading-tight tracking-tight text-ink">
              {dictionary['common.tagline']}
            </h1>
            <p className="max-w-md text-sm leading-7 text-ink-muted">
              {dictionary['auth.register.subtitle']}
            </p>
          </div>
          <ul className="space-y-3 text-sm text-ink-soft">
            {[
              dictionary['auth.feature1'],
              dictionary['auth.feature2'],
              dictionary['auth.feature3'],
            ].map((feature) => (
              <li key={feature} className="flex items-center gap-3">
                <span className="flex size-5 items-center justify-center rounded-full bg-success-soft text-success-ink">
                  <svg viewBox="0 0 16 16" className="size-3" fill="none" aria-hidden>
                    <path
                      d="m3.5 8.5 3 3 6-7"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </span>
                {feature}
              </li>
            ))}
          </ul>
          <div className="grid-lines relative mt-2 h-44 max-w-md overflow-hidden rounded-2xl border border-line bg-surface/70 p-4 shadow-xs">
            <div className="absolute inset-0 bg-gradient-to-t from-canvas via-transparent to-transparent" />
            <div className="relative flex h-full flex-col justify-between">
              <div className="flex items-center gap-2 text-[11px] text-ink-muted">
                <span className="size-2 rounded-full bg-success" />
                <span dir="ltr" className="font-mono">
                  deployment · ready
                </span>
              </div>
              <div className="space-y-2">
                <div className="h-2 w-2/3 rounded-full bg-accent/25" />
                <div className="h-2 w-1/2 rounded-full bg-ink/10" />
                <div className="h-2 w-3/4 rounded-full bg-ink/10" />
              </div>
              <p className="text-xs text-ink-faint">{dictionary['auth.feature3']}</p>
            </div>
          </div>
        </section>

        <section className="mx-auto w-full max-w-md">
          <div className="mb-6 flex justify-center lg:hidden">
            <Brand name={dictionary['common.appName']} tagline={dictionary['common.tagline']} />
          </div>
          {children}
          <p className="mt-4 text-center text-[11px] leading-5 text-ink-faint">
            {dictionary['auth.demoNotice']}
          </p>
        </section>
      </div>
    </div>
  );
}
