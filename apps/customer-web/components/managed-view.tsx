'use client';

import { Database, HardDriveDownload } from 'lucide-react';
import { useState } from 'react';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, toast } from '@abarhost/ui';
import { useI18n } from '@abarhost/localization/react';
import { browserApi } from '@/lib/client-api';
import { errorText } from '@/lib/errors';

export interface ManagedAllocationView {
  id: string;
  databaseName: string;
  username: string;
  bucketName: string | null;
  accessKey: string | null;
  connectionHost: string | null;
  connectionPort: number | null;
  quotaMb: number;
  priceIrr: string;
  status: string;
  instance: { id: string; name: string; type: string; endpoint: string | null };
}

export function ManagedView({
  workspaceId,
  initial,
}: {
  workspaceId: string;
  initial: ManagedAllocationView[];
}) {
  const { t, locale } = useI18n();
  const [items, setItems] = useState(initial);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function backup(allocation: ManagedAllocationView) {
    setBusy(allocation.id);
    setError(null);
    try {
      await browserApi.post(
        `/workspaces/${workspaceId}/managed-allocations/${allocation.id}/backups`,
        {},
      );
      toast.success(t('managed.backupCreated'));
    } catch (caught) {
      setError(errorText(locale, caught));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-4">
      {error ? <p className="text-sm text-danger">{error}</p> : null}
      {items.length === 0 ? (
        <p className="text-sm text-ink-muted">{t('managed.empty')}</p>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {items.map((allocation) => (
            <Card key={allocation.id}>
              <CardHeader className="flex-row items-center justify-between">
                <div>
                  <CardTitle>{allocation.databaseName}</CardTitle>
                  <p className="mt-1 text-[11px] text-ink-muted">
                    {allocation.instance.name} · {allocation.instance.type}
                  </p>
                </div>
                <Badge tone={allocation.status === 'ACTIVE' ? 'success' : 'warning'}>
                  {allocation.status}
                </Badge>
              </CardHeader>
              <CardContent className="space-y-3 pt-4">
                <dl className="grid grid-cols-2 gap-2 text-[11px] text-ink-muted">
                  <div>
                    <dt>{t('managed.host')}</dt>
                    <dd className="font-mono text-ink" dir="ltr">
                      {allocation.connectionHost ?? allocation.instance.endpoint}
                      {allocation.connectionPort ? `:${allocation.connectionPort}` : ''}
                    </dd>
                  </div>
                  <div>
                    <dt>{t('managed.database')}</dt>
                    <dd className="font-mono text-ink" dir="ltr">
                      {allocation.bucketName ?? allocation.databaseName}
                    </dd>
                  </div>
                  <div>
                    <dt>{t('managed.username')}</dt>
                    <dd className="font-mono text-ink" dir="ltr">
                      {allocation.accessKey ?? allocation.username}
                    </dd>
                  </div>
                  <div>
                    <dt>{t('managed.quota')}</dt>
                    <dd className="text-ink">{allocation.quotaMb} MB</dd>
                  </div>
                </dl>
                <div className="flex items-center justify-between">
                  <p className="text-[11px] text-ink-muted">
                    {Number(allocation.priceIrr).toLocaleString(
                      locale === 'fa' ? 'fa-IR' : 'en-US',
                    )}{' '}
                    {t('common.toman')} / {t('adminPlans.month')}
                  </p>
                  {allocation.instance.type === 'POSTGRESQL' ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      loading={busy === allocation.id}
                      onClick={() => void backup(allocation)}
                    >
                      <HardDriveDownload />
                      {t('managed.backup')}
                    </Button>
                  ) : null}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
