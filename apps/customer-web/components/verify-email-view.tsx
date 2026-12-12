'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Alert, Button } from '@abarhost/ui';
import { useI18n } from '@abarhost/localization/react';
import { browserApi } from '@/lib/client-api';

export function VerifyEmailView({ token }: { token: string }) {
  const { t } = useI18n();
  const [state, setState] = useState<'loading' | 'success' | 'error'>('loading');

  useEffect(() => {
    let cancelled = false;
    async function verify() {
      try {
        await browserApi.post('/auth/verify-email', { token });
        if (!cancelled) setState('success');
      } catch {
        if (!cancelled) setState('error');
      }
    }
    void verify();
    return () => {
      cancelled = true;
    };
  }, [token]);

  return (
    <div className="rounded-2xl border border-line bg-surface p-6 shadow-sm">
      <h1 className="text-lg font-semibold text-ink">
        {state === 'success'
          ? t('verifyEmail.successTitle')
          : state === 'error'
            ? t('verifyEmail.errorTitle')
            : t('verifyEmail.title')}
      </h1>
      <p className="mt-2 text-sm leading-7 text-ink-muted">
        {state === 'success'
          ? t('verifyEmail.success')
          : state === 'error'
            ? t('verifyEmail.error')
            : t('verifyEmail.verifying')}
      </p>
      {state === 'error' ? (
        <Alert variant="danger" className="mt-4">
          {t('verifyEmail.invalid')}
        </Alert>
      ) : null}
      {state !== 'loading' ? (
        <div className="mt-5 flex flex-wrap gap-2">
          <Link href={state === 'success' ? '/dashboard' : '/login'}>
            <Button size="sm">
              {state === 'success' ? t('verifyEmail.goDashboard') : t('verifyEmail.goLogin')}
            </Button>
          </Link>
        </div>
      ) : null}
    </div>
  );
}
