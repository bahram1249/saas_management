'use client';

import { CheckCircle2, MailWarning } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { InvitationPreview, MeResponse } from '@abarhost/contracts';
import { Alert, Badge, Brand, Button, Card, CardContent } from '@abarhost/ui';
import { formatDate } from '@abarhost/localization';
import { useI18n } from '@abarhost/localization/react';
import { browserApi } from '@/lib/client-api';
import { errorText } from '@/lib/errors';
import { WORKSPACE_COOKIE } from '@/lib/cookie-names';
import { setClientCookie } from '@/lib/cookies-client';
import { LogoutButton } from './app-shell';

export function InvitationView({
  token,
  preview,
  me,
}: {
  token: string;
  preview: InvitationPreview;
  me: MeResponse | null;
}) {
  const { t, locale, dictionary } = useI18n();
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dict = dictionary as unknown as Record<string, string>;
  const wrongEmail = me ? me.user.email.toLowerCase() !== preview.email.toLowerCase() : false;
  const next = `/invitations/${token}`;

  async function accept() {
    setPending(true);
    setError(null);
    try {
      const result = await browserApi.post<{ workspace: { id: string }; role: string }>(
        `/invitations/${token}/accept`,
      );
      setClientCookie(WORKSPACE_COOKIE, result.workspace.id);
      setAccepted(true);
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
        <CardContent className="space-y-5 p-6">
          <div className="space-y-1">
            <h1 className="text-xl font-semibold tracking-tight text-ink">
              {t('invitation.title')}
            </h1>
            <p className="text-sm leading-6 text-ink-muted">
              {t('invitation.subtitle', { workspace: preview.workspaceName })}
            </p>
          </div>

          <div className="space-y-2 rounded-lg border border-line bg-surface-2 p-3 text-sm">
            <div className="flex items-center justify-between gap-3">
              <span className="text-ink-muted">{t('team.inviteEmail')}</span>
              <bdi dir="ltr" className="font-mono text-xs text-ink">
                {preview.email}
              </bdi>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-ink-muted">{t('common.role')}</span>
              <Badge tone="accent">
                {dict[`common.${preview.role.toLowerCase()}`] ?? preview.role}
              </Badge>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-ink-muted">{t('common.expiresAt')}</span>
              <span className="text-xs text-ink-soft">{formatDate(preview.expiresAt, locale)}</span>
            </div>
            <p className="border-t border-line pt-2 text-[11px] text-ink-muted">
              {t('invitation.invitedBy', { name: preview.invitedByName })}
            </p>
          </div>

          {error ? <Alert variant="danger">{error}</Alert> : null}

          {!me ? (
            <div className="space-y-3">
              <Alert variant="info">{t('invitation.loginPrompt')}</Alert>
              <div className="grid gap-2">
                <Link href={`/login?next=${encodeURIComponent(next)}`}>
                  <Button className="w-full">{t('invitation.login')}</Button>
                </Link>
                <Link href={`/register?next=${encodeURIComponent(next)}`}>
                  <Button variant="secondary" className="w-full">
                    {t('invitation.register')}
                  </Button>
                </Link>
              </div>
            </div>
          ) : accepted ? (
            <Alert variant="success" title={t('invitation.accepted')} />
          ) : wrongEmail ? (
            <div className="space-y-3">
              <Alert variant="warning">
                {t('invitation.wrongEmail', { email: preview.email })}
              </Alert>
              <div className="flex items-center justify-between rounded-lg border border-line p-2">
                <span className="flex items-center gap-2 px-1 text-xs text-ink-muted">
                  <MailWarning className="size-4" />
                  <bdi dir="ltr">{me.user.email}</bdi>
                </span>
                <LogoutButton />
              </div>
            </div>
          ) : (
            <Button className="w-full" loading={pending} onClick={() => void accept()}>
              <CheckCircle2 />
              {pending ? t('invitation.accepting') : t('invitation.accept')}
            </Button>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
