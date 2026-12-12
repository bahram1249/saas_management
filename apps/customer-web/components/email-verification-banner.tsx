'use client';

import { useState } from 'react';
import { Alert, Button, toast } from '@abarhost/ui';
import { useI18n } from '@abarhost/localization/react';
import { browserApi } from '@/lib/client-api';

export function EmailVerificationBanner({ email }: { email: string }) {
  const { t } = useI18n();
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function resend() {
    setSending(true);
    setError(null);
    try {
      await browserApi.post('/auth/resend-verification', {});
      setSent(true);
      toast.success(t('emailVerification.sent'));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t('emailVerification.failed'));
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="space-y-2 rounded-xl border border-warning/30 bg-warning-soft p-4 text-sm text-warning-ink">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="font-medium">{t('emailVerification.title')}</p>
          <p className="mt-1 text-xs leading-6 opacity-90">
            {t('emailVerification.description', { email })}
          </p>
        </div>
        <Button
          size="sm"
          variant="secondary"
          loading={sending}
          disabled={sent}
          onClick={() => void resend()}
          className="shrink-0"
        >
          {sent ? t('emailVerification.resent') : t('emailVerification.resend')}
        </Button>
      </div>
      {sent ? <p className="text-xs opacity-90">{t('emailVerification.checkInbox')}</p> : null}
      {error ? <Alert variant="danger">{error}</Alert> : null}
    </div>
  );
}
