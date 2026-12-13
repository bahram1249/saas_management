'use client';

import {
  Bell,
  CreditCard,
  Database,
  FolderKanban,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import type { MeResponse, WorkspaceRole, WorkspaceSummary } from '@abarhost/contracts';
import { Avatar, Brand, cn } from '@abarhost/ui';
import { useI18n } from '@abarhost/localization/react';
import { browserApi } from '@/lib/client-api';
import { ThemeToggle } from './theme';
import { WorkspaceSwitcher } from './workspace-switcher';

export function LogoutButton({ compact = false }: { compact?: boolean }) {
  const { t } = useI18n();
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

  if (compact) {
    return (
      <button
        type="button"
        onClick={() => void logout()}
        disabled={pending}
        aria-label={t('common.logout')}
        title={t('common.logout')}
        className="flex size-8 items-center justify-center rounded-md text-ink-muted transition-colors hover:bg-surface-2 hover:text-danger focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/50 disabled:opacity-50"
      >
        <LogOut className="size-4" />
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={() => void logout()}
      disabled={pending}
      className="flex w-full items-center gap-2 rounded-md px-2 py-2 text-sm text-ink-soft transition-colors hover:bg-surface-2 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/50"
    >
      <LogOut className="size-4" />
      {t('common.logout')}
    </button>
  );
}

const roleAtLeast = (role: WorkspaceRole, minimum: WorkspaceRole): boolean => {
  const rank: Record<WorkspaceRole, number> = { VIEWER: 1, DEVELOPER: 2, ADMIN: 3, OWNER: 4 };
  return rank[role] >= rank[minimum];
};

function NavLinks({
  role,
  isAdmin,
  onNavigate,
}: {
  role: WorkspaceRole;
  isAdmin: boolean;
  onNavigate?: () => void;
}) {
  const { t } = useI18n();
  const pathname = usePathname();
  const items = [
    { href: '/dashboard', label: t('nav.overview'), icon: LayoutDashboard },
    { href: '/projects', label: t('nav.projects'), icon: FolderKanban },
    { href: '/managed', label: t('nav.managed'), icon: Database },
    { href: '/billing', label: t('nav.billing'), icon: CreditCard },
    { href: '/notifications', label: t('nav.notifications'), icon: Bell },
    { href: '/team', label: t('nav.team'), icon: Users },
    ...(roleAtLeast(role, 'ADMIN')
      ? [{ href: '/tokens', label: t('nav.tokens'), icon: KeyRound }]
      : []),
    { href: '/settings', label: t('nav.settings'), icon: Settings },
  ];

  return (
    <nav className="flex flex-col gap-0.5" aria-label={t('nav.overview')}>
      {items.map((item) => {
        const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'group flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/50',
              active
                ? 'bg-accent-soft font-medium text-accent-ink'
                : 'text-ink-soft hover:bg-surface-2 hover:text-ink',
            )}
          >
            <Icon className={cn('size-4', active ? 'text-accent' : 'text-ink-faint')} />
            {item.label}
          </Link>
        );
      })}
      {isAdmin ? (
        <Link
          href="/admin"
          onClick={onNavigate}
          className="mt-2 flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm text-ink-soft transition-colors hover:bg-surface-2 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/50"
        >
          <ShieldCheck className="size-4 text-ink-faint" />
          {t('nav.admin')}
        </Link>
      ) : null}
    </nav>
  );
}

function SidebarContent({
  me,
  workspace,
  onNavigate,
}: {
  me: MeResponse;
  workspace: WorkspaceSummary;
  onNavigate?: () => void;
}) {
  const { t } = useI18n();
  return (
    <div className="flex h-full flex-col gap-5 p-3">
      <div className="px-1.5 pt-1">
        <Link href="/dashboard" onClick={onNavigate} aria-label={t('common.appName')}>
          <Brand name={t('common.appName')} tagline={t('common.tagline')} />
        </Link>
      </div>
      <div>
        <p className="mb-1.5 px-1.5 text-[11px] font-medium text-ink-faint">
          {t('nav.currentWorkspace')}
        </p>
        <WorkspaceSwitcher workspaces={me.workspaces} activeId={workspace.id} />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <NavLinks role={workspace.role} isAdmin={me.user.isPlatformAdmin} onNavigate={onNavigate} />
      </div>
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
          <LogoutButton compact />
        </div>
      </div>
    </div>
  );
}

export function AppShell({
  me,
  workspace,
  children,
}: {
  me: MeResponse;
  workspace: WorkspaceSummary;
  children: ReactNode;
}) {
  const { t } = useI18n();
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (!mobileOpen) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileOpen(false);
    };
    document.addEventListener('keydown', handleKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', handleKey);
      document.body.style.overflow = '';
    };
  }, [mobileOpen]);

  return (
    <div className="min-h-dvh bg-canvas">
      <div className="lg:grid lg:min-h-dvh lg:grid-cols-[264px_1fr]">
        <aside className="sticky top-0 hidden h-dvh border-e border-line bg-surface lg:block">
          <SidebarContent me={me} workspace={workspace} />
        </aside>

        <div className="min-w-0">
          <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-line bg-canvas/85 px-4 backdrop-blur-md sm:px-6">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="flex size-9 items-center justify-center rounded-md text-ink-soft hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/50 lg:hidden"
              aria-label={t('common.dashboard')}
              aria-expanded={mobileOpen}
            >
              <Menu className="size-5" />
            </button>
            <span className="lg:hidden">
              <Brand name={t('common.appName')} className="[&>span>span]:hidden" />
            </span>
            <div className="flex-1" />
            <ThemeToggle
              labels={{ light: t('common.theme.light'), dark: t('common.theme.dark') }}
            />
            <Link
              href="/settings"
              aria-label={t('common.settings')}
              className="rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/50"
            >
              <Avatar name={me.user.name} className="size-8" />
            </Link>
          </header>

          <main className="mx-auto w-full max-w-[1280px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
            {children}
          </main>
        </div>
      </div>

      {mobileOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            aria-label={t('common.close')}
            className="absolute inset-0 bg-ink/30 backdrop-blur-[2px]"
            onClick={() => setMobileOpen(false)}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t('common.dashboard')}
            className="absolute inset-y-0 start-0 w-[min(86vw,300px)] border-e border-line bg-surface shadow-lg"
          >
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label={t('common.close')}
              className="absolute end-3 top-3 z-10 flex size-8 items-center justify-center rounded-md text-ink-muted hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/50"
            >
              <X className="size-4" />
            </button>
            <SidebarContent me={me} workspace={workspace} onNavigate={() => setMobileOpen(false)} />
          </div>
        </div>
      ) : null}
    </div>
  );
}
