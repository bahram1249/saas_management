'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import type { WorkspaceSummary } from '@abarhost/contracts';
import { Alert, Brand, Button, Card, CardContent, FormField, Input } from '@abarhost/ui';
import { useI18n } from '@abarhost/localization/react';
import { browserApi } from '@/lib/client-api';
import { errorText } from '@/lib/errors';
import { WORKSPACE_COOKIE } from '@/lib/cookie-names';
import { setClientCookie } from '@/lib/cookies-client';

export function OnboardingView({ userName }: { userName: string }) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const [name, setName] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setPending(true);
    try {
      const workspace = await browserApi.post<WorkspaceSummary>('/workspaces', {
        name: name.trim(),
      });
      setClientCookie(WORKSPACE_COOKIE, workspace.id);
      router.push('/dashboard');
      router.refresh();
    } catch (err) {
      setError(errorText(locale, err));
      setPending(false);
    }
  }

  return (
    <div className="auth-surface flex min-h-dvh flex-col items-center justify-center gap-6 px-4 py-10">
      <Brand name={t('common.appName')} tagline={t('common.tagline')} />
      <Card className="w-full max-w-md">
        <CardContent className="p-6">
          <div className="mb-5 space-y-1">
            <h1 className="text-xl font-semibold tracking-tight text-ink">
              {t('nav.createWorkspace')}
            </h1>
            <p className="text-sm leading-6 text-ink-muted">{t('nav.createWorkspaceDesc')}</p>
            <p className="text-xs text-ink-faint">{userName}</p>
          </div>
          <form onSubmit={create} className="space-y-4">
            {error ? <Alert variant="danger">{error}</Alert> : null}
            <FormField label={t('nav.workspaceName')} htmlFor="workspace-name" required>
              <Input
                id="workspace-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder={t('nav.workspaceNamePlaceholder')}
                autoFocus
                required
              />
            </FormField>
            <Button type="submit" className="w-full" loading={pending}>
              {t('common.create')}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
