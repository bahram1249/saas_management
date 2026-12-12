'use client';

import { Check, ChevronsUpDown, Plus } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import type { WorkspaceSummary } from '@abarhost/contracts';
import { Button, Dialog, FormField, Input } from '@abarhost/ui';
import { useI18n } from '@abarhost/localization/react';
import { browserApi } from '@/lib/client-api';
import { errorText } from '@/lib/errors';
import { WORKSPACE_COOKIE } from '@/lib/cookie-names';
import { setClientCookie } from '@/lib/cookies-client';

export function WorkspaceSwitcher({
  workspaces,
  activeId,
  compact = false,
}: {
  workspaces: WorkspaceSummary[];
  activeId: string;
  compact?: boolean;
}) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const active = workspaces.find((workspace) => workspace.id === activeId) ?? workspaces[0];

  function select(id: string) {
    setClientCookie(WORKSPACE_COOKIE, id);
    setListOpen(false);
    startTransition(() => router.refresh());
  }

  async function create() {
    setError(null);
    if (name.trim().length < 2) {
      setError(t('errors.VALIDATION_FAILED'));
      return;
    }
    try {
      const workspace = await browserApi.post<WorkspaceSummary>('/workspaces', {
        name: name.trim(),
      });
      setClientCookie(WORKSPACE_COOKIE, workspace.id);
      setOpen(false);
      setName('');
      router.push('/dashboard');
      router.refresh();
    } catch (err) {
      setError(errorText(locale, err));
    }
  }

  if (!active) return null;

  return (
    <>
      <div className="relative">
        <button
          type="button"
          onClick={() => setListOpen((value) => !value)}
          aria-expanded={listOpen}
          aria-haspopup="listbox"
          className="flex w-full items-center gap-2.5 rounded-lg border border-line bg-surface px-3 py-2 text-start transition-colors hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/50"
        >
          <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-accent-soft text-xs font-semibold text-accent-ink">
            {active.name.slice(0, 1)}
          </span>
          <span className="min-w-0 flex-1">
            <span className={compact ? 'sr-only' : 'block truncate text-xs font-medium text-ink'}>
              {active.name}
            </span>
            <span className={compact ? 'sr-only' : 'block text-[11px] text-ink-muted'}>
              {t(`common.${active.role.toLowerCase()}`)}
            </span>
          </span>
          <ChevronsUpDown className="size-3.5 shrink-0 text-ink-faint" aria-hidden />
        </button>

        {listOpen ? (
          <>
            <button
              type="button"
              aria-label={t('common.close')}
              className="fixed inset-0 z-40 cursor-default"
              onClick={() => setListOpen(false)}
            />
            <div
              role="listbox"
              aria-label={t('common.workspaces')}
              className="absolute inset-x-0 top-full z-50 mt-1 overflow-hidden rounded-lg border border-line bg-surface p-1 shadow-md"
            >
              {workspaces.map((workspace) => (
                <button
                  key={workspace.id}
                  type="button"
                  role="option"
                  aria-selected={workspace.id === active.id}
                  onClick={() => select(workspace.id)}
                  className="flex w-full items-center gap-2 rounded-md px-2 py-2 text-start text-xs text-ink-soft transition-colors hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/50"
                >
                  <span className="flex size-6 shrink-0 items-center justify-center rounded bg-surface-3 text-[11px] font-medium text-ink">
                    {workspace.name.slice(0, 1)}
                  </span>
                  <span className="min-w-0 flex-1 truncate">{workspace.name}</span>
                  {workspace.id === active.id ? <Check className="size-3.5 text-accent" /> : null}
                </button>
              ))}
              <div className="my-1 h-px bg-line" />
              <button
                type="button"
                onClick={() => {
                  setListOpen(false);
                  setOpen(true);
                }}
                className="flex w-full items-center gap-2 rounded-md px-2 py-2 text-start text-xs font-medium text-accent-ink transition-colors hover:bg-accent-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/50"
              >
                <Plus className="size-3.5" />
                {t('nav.newWorkspace')}
              </button>
            </div>
          </>
        ) : null}
      </div>

      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={t('nav.createWorkspace')}
        description={t('nav.createWorkspaceDesc')}
        closeLabel={t('common.close')}
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button loading={pending} onClick={() => startTransition(() => void create())}>
              {t('common.create')}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <FormField label={t('nav.workspaceName')} htmlFor="workspace-name" required>
            <Input
              id="workspace-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder={t('nav.workspaceNamePlaceholder')}
              autoFocus
            />
          </FormField>
          {error ? <p className="text-sm text-danger">{error}</p> : null}
        </div>
      </Dialog>
    </>
  );
}
