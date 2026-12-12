'use client';

import { AlertTriangle } from 'lucide-react';
import { Button } from '@abarhost/ui';
import { useI18n } from '@abarhost/localization/react';

export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  const { t } = useI18n();
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 px-6 text-center">
      <span className="flex size-11 items-center justify-center rounded-xl bg-danger-soft text-danger-ink">
        <AlertTriangle className="size-5" />
      </span>
      <div className="space-y-1">
        <h1 className="text-lg font-semibold text-ink">{t('common.somethingWrong')}</h1>
        <p className="max-w-md text-sm leading-6 text-ink-muted">
          {t('common.somethingWrongDesc')}
        </p>
      </div>
      <Button onClick={reset}>{t('common.retry')}</Button>
    </div>
  );
}
