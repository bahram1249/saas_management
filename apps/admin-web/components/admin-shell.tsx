'use client';

import { Boxes, LayoutDashboard, LogOut, ServerCog, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import type { MeResponse } from '@abarhost/contracts';
import { Avatar, Brand, cn } from '@abarhost/ui';
import { useI18n } from '@abarhost/localization/react';
import { browserApi } from '@/lib/client-api';
import { AdminThemeToggle } from './theme-toggle';

export function AdminShell({ me, children }: { me: MeResponse; children: ReactNode }) {
  const { t } = useI18n();
  const pathname = usePathname();
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function logout() {
    setPending(true);
    try {
      await browserApi.post('/auth/logout');
    } finally {
      router.push('/login');
      router.refresh();
    }
  }

  const active = pathname === '/' || pathname.startsWith('/overview');
  const serversActive = pathname.startsWith('/servers');
  const plansActive = pathname.startsWith('/plans');

  return (
    <div className="min-h-dvh bg-canvas">
      <div className="lg:grid lg:min-h-dvh lg:grid-cols-[240px_1fr]">
        <aside className="sticky top-0 hidden h-dvh flex-col border-e border-line bg-surface p-3 lg:flex">
          <div className="px-1.5 pt-1">
            <Brand name={t('common.appName')} tagline={t('admin.title')} />
          </div>
          <div className="mt-5 flex items-center gap-2 rounded-md border border-accent/20 bg-accent-soft px-2.5 py-2 text-xs font-medium text-accent-ink">
            <ShieldCheck className="size-3.5" />
            {t('admin.platformAdmin')}
          </div>
          <nav className="mt-4 flex-1" aria-label={t('admin.title')}>
            <Link
              href="/"
              aria-current={active ? 'page' : undefined}
              className={cn(
                'flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/50',
                active
                  ? 'bg-accent-soft font-medium text-accent-ink'
                  : 'text-ink-soft hover:bg-surface-2 hover:text-ink',
              )}
            >
              <LayoutDashboard className="size-4" />
              {t('admin.nav.overview')}
            </Link>
            <Link
              href="/plans"
              aria-current={plansActive ? 'page' : undefined}
              className={cn(
                'mt-0.5 flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/50',
                plansActive
                  ? 'bg-accent-soft font-medium text-accent-ink'
                  : 'text-ink-soft hover:bg-surface-2 hover:text-ink',
              )}
            >
              <Boxes className="size-4" />
              {t('adminPlans.title')}
            </Link>
            <Link
              href="/servers"
              aria-current={serversActive ? 'page' : undefined}
              className={cn(
                'mt-0.5 flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/50',
                serversActive
                  ? 'bg-accent-soft font-medium text-accent-ink'
                  : 'text-ink-soft hover:bg-surface-2 hover:text-ink',
              )}
            >
              <ServerCog className="size-4" />
              {t('servers.title')}
            </Link>
          </nav>
          <div className="rounded-lg border border-line bg-surface-2/60 p-2">
            <div className="flex items-center gap-2 px-1 py-1">
              <Avatar name={me.user.name} className="size-8" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-medium text-ink">{me.user.name}</p>
                <p
                  className="truncate text-[11px] text-ink-muted"
                  dir="ltr"
                  style={{ textAlign: 'start' }}
                >
                  {me.user.email}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void logout()}
                disabled={pending}
                aria-label={t('common.logout')}
                className="flex size-8 items-center justify-center rounded-md text-ink-muted hover:bg-surface-2 hover:text-danger focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/50"
              >
                <LogOut className="size-4" />
              </button>
            </div>
          </div>
        </aside>

        <div className="min-w-0">
          <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-line bg-canvas/85 px-4 backdrop-blur-md sm:px-6">
            <span className="lg:hidden">
              <Brand name={t('common.appName')} tagline={t('admin.title')} />
            </span>
            <div className="flex-1" />
            <span className="hidden items-center gap-1.5 rounded-full border border-accent/20 bg-accent-soft px-2.5 py-1 text-[11px] font-medium text-accent-ink sm:flex">
              <ShieldCheck className="size-3" />
              {t('admin.platformAdmin')}
            </span>
            <AdminThemeToggle
              labels={{ light: t('common.theme.light'), dark: t('common.theme.dark') }}
            />
            <button
              type="button"
              onClick={() => void logout()}
              aria-label={t('common.logout')}
              className="flex size-9 items-center justify-center rounded-md text-ink-muted hover:bg-surface-2 hover:text-danger focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/50 lg:hidden"
            >
              <LogOut className="size-4" />
            </button>
          </header>
          <main className="mx-auto w-full max-w-[1400px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
            {children}
          </main>
        </div>
      </div>
    </div>
  );
}
