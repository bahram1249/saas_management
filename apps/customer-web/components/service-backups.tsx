'use client';

import { DatabaseBackup, RotateCcw, Save } from 'lucide-react';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Dialog,
  EmptyState,
  FormField,
  Input,
  Select,
  StatusPill,
  toast,
} from '@abarhost/ui';
import { formatBytes, formatRelativeTime } from '@abarhost/localization';
import { useI18n } from '@abarhost/localization/react';
import { browserApi } from '@/lib/client-api';
import { errorText } from '@/lib/errors';

interface BackupItem {
  id: string;
  status: string;
  strategy: string;
  sizeBytes: string | null;
  checksum: string | null;
  restoreCount: number;
  errorCode: string | null;
  errorMessage: string | null;
  createdAt: string;
  completedAt: string | null;
  restores: Array<{ status: string; targetServiceId: string; createdAt: string }>;
}

interface BackupPolicy {
  enabled: boolean;
  intervalHours: number;
  retentionDays: number;
  maxBackups: number;
  nextRunAt: string | null;
}

interface BackupSummary {
  totalBytes: string;
  monthlyCostIrr: number;
  currency: string;
}

export function ServiceBackups({
  serviceId,
  projectId,
  workspaceId,
  canManage,
  canAdminister,
}: {
  serviceId: string;
  projectId: string;
  workspaceId: string;
  canManage: boolean;
  canAdminister: boolean;
}) {
  const { t, locale } = useI18n();
  const [items, setItems] = useState<BackupItem[]>([]);
  const [summary, setSummary] = useState<BackupSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [restoreTarget, setRestoreTarget] = useState<BackupItem | null>(null);
  const [restoreNewTarget, setRestoreNewTarget] = useState<BackupItem | null>(null);
  const [policy, setPolicy] = useState<BackupPolicy | null>(null);
  const [policyEnabled, setPolicyEnabled] = useState(false);
  const [policyInterval, setPolicyInterval] = useState(24);
  const [policyRetention, setPolicyRetention] = useState(14);
  const [policyMax, setPolicyMax] = useState(10);
  const [policySaving, setPolicySaving] = useState(false);

  const base = `/workspaces/${workspaceId}/projects/${projectId}/services/${serviceId}/backups`;

  const load = useCallback(async () => {
    try {
      const response = await browserApi.get<{ items: BackupItem[]; summary: BackupSummary }>(base);
      setItems(response.items);
      setSummary(response.summary);
      const current = await browserApi.get<BackupPolicy | null>(`${base}/policy`);
      setPolicy(current);
      if (current) {
        setPolicyEnabled(current.enabled);
        setPolicyInterval(current.intervalHours);
        setPolicyRetention(current.retentionDays);
        setPolicyMax(current.maxBackups);
      }
    } catch (err) {
      setError(errorText(locale, err));
    }
  }, [base, locale]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!items.some((item) => item.status === 'PENDING' || item.status === 'RUNNING')) return;
    const timer = window.setInterval(() => void load(), 4000);
    return () => window.clearInterval(timer);
  }, [items, load]);

  async function createBackup() {
    setBusy('create');
    setError(null);
    try {
      await browserApi.post(base, {});
      toast.success(t('serviceDetail.backupQueued'));
      await load();
    } catch (err) {
      setError(errorText(locale, err));
    } finally {
      setBusy(null);
    }
  }

  async function restore(backup: BackupItem) {
    setBusy(backup.id);
    setError(null);
    try {
      await browserApi.post(`${base}/${backup.id}/restore`, {});
      toast.success(t('serviceDetail.restoreQueued'));
      setRestoreTarget(null);
      await load();
    } catch (err) {
      setError(errorText(locale, err));
    } finally {
      setBusy(null);
    }
  }

  async function restoreNew(backup: BackupItem) {
    setBusy(`new-${backup.id}`);
    setError(null);
    try {
      await browserApi.post(`${base}/${backup.id}/restore-new`, {});
      toast.success(t('serviceDetail.restoreNewQueued'));
      setRestoreNewTarget(null);
      await load();
    } catch (err) {
      setError(errorText(locale, err));
    } finally {
      setBusy(null);
    }
  }

  async function savePolicy(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPolicySaving(true);
    setError(null);
    try {
      await browserApi.put(`${base}/policy`, {
        enabled: policyEnabled,
        intervalHours: policyInterval,
        retentionDays: policyRetention,
        maxBackups: policyMax,
      });
      toast.success(t('serviceDetail.backupPolicySaved'));
      await load();
    } catch (err) {
      setError(errorText(locale, err));
    } finally {
      setPolicySaving(false);
    }
  }

  return (
    <>
      <Card>
        <CardHeader className="flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>{t('serviceDetail.backups')}</CardTitle>
            <p className="mt-1 text-xs text-ink-muted">{t('serviceDetail.backupsDesc')}</p>
          </div>
          {canManage ? (
            <Button size="sm" loading={busy === 'create'} onClick={() => void createBackup()}>
              <DatabaseBackup />
              {t('serviceDetail.createBackup')}
            </Button>
          ) : null}
        </CardHeader>
        <CardContent className="space-y-4 pt-4">
          {error ? <Alert variant="danger">{error}</Alert> : null}
          {summary ? (
            <div className="flex flex-wrap gap-4 rounded-lg border border-line bg-surface-muted p-3 text-xs text-ink-muted">
              <span>
                {t('serviceDetail.backupStorage')}:{' '}
                <strong className="text-ink">
                  {formatBytes(Number(summary.totalBytes), locale)}
                </strong>
              </span>
              <span>
                {t('serviceDetail.backupCost')}:{' '}
                <strong className="text-ink">
                  {summary.monthlyCostIrr.toLocaleString(locale === 'fa' ? 'fa-IR' : 'en-US')}{' '}
                  {t('common.toman')}
                </strong>
              </span>
            </div>
          ) : null}
          {items.length === 0 ? (
            <EmptyState
              icon={DatabaseBackup}
              title={t('serviceDetail.noBackups')}
              description={t('serviceDetail.backupsDesc')}
              className="border-0 bg-transparent px-0 py-4"
            />
          ) : (
            <div className="divide-y divide-line">
              {items.map((backup) => (
                <div
                  key={backup.id}
                  className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-ink">
                      <span className="font-mono text-xs" dir="ltr">
                        {backup.id.slice(0, 10)}
                      </span>
                      <StatusPill
                        status={backup.status}
                        label={t(`serviceDetail.backupStatus.${backup.status}`)}
                      />
                      <Badge tone="neutral">{backup.strategy}</Badge>
                    </p>
                    <p className="mt-1 text-[11px] text-ink-muted">
                      {formatRelativeTime(backup.createdAt, locale)}
                      {backup.sizeBytes
                        ? ` · ${formatBytes(Number(backup.sizeBytes), locale)}`
                        : ''}
                      {backup.restoreCount > 0
                        ? ` · ${t('serviceDetail.restoreCount', { count: String(backup.restoreCount) })}`
                        : ''}
                    </p>
                    {backup.errorMessage ? (
                      <p className="mt-1 text-[11px] text-danger">{backup.errorMessage}</p>
                    ) : null}
                  </div>
                  {canManage && backup.status === 'SUCCEEDED' ? (
                    <div className="flex flex-wrap gap-1">
                      <Button
                        size="sm"
                        variant="secondary"
                        loading={busy === backup.id}
                        onClick={() => setRestoreTarget(backup)}
                      >
                        <RotateCcw />
                        {t('serviceDetail.restore')}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        loading={busy === `new-${backup.id}`}
                        onClick={() => setRestoreNewTarget(backup)}
                      >
                        {t('serviceDetail.restoreNew')}
                      </Button>
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          )}

          {canAdminister ? (
            <form onSubmit={savePolicy} className="space-y-3 border-t border-line pt-4">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-sm font-medium text-ink">{t('serviceDetail.backupPolicy')}</p>
                  <p className="mt-1 text-[11px] text-ink-muted">
                    {policy?.nextRunAt
                      ? t('serviceDetail.backupNextRun', {
                          when: formatRelativeTime(policy.nextRunAt, locale),
                        })
                      : t('serviceDetail.backupPolicyDesc')}
                  </p>
                </div>
                <Select
                  value={policyEnabled ? 'on' : 'off'}
                  onChange={(event) => setPolicyEnabled(event.target.value === 'on')}
                  className="h-9 w-32 text-xs"
                >
                  <option value="on">{t('common.enabled')}</option>
                  <option value="off">{t('common.disabled')}</option>
                </Select>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <FormField label={t('serviceDetail.backupInterval')} htmlFor="backup-interval">
                  <Input
                    id="backup-interval"
                    type="number"
                    min={1}
                    max={168}
                    value={policyInterval}
                    onChange={(event) => setPolicyInterval(Number(event.target.value))}
                  />
                </FormField>
                <FormField label={t('serviceDetail.backupRetention')} htmlFor="backup-retention">
                  <Input
                    id="backup-retention"
                    type="number"
                    min={1}
                    max={365}
                    value={policyRetention}
                    onChange={(event) => setPolicyRetention(Number(event.target.value))}
                  />
                </FormField>
                <FormField label={t('serviceDetail.backupMax')} htmlFor="backup-max">
                  <Input
                    id="backup-max"
                    type="number"
                    min={1}
                    max={90}
                    value={policyMax}
                    onChange={(event) => setPolicyMax(Number(event.target.value))}
                  />
                </FormField>
              </div>
              <div className="flex justify-end">
                <Button type="submit" size="sm" loading={policySaving}>
                  <Save />
                  {t('common.save')}
                </Button>
              </div>
            </form>
          ) : null}
        </CardContent>
      </Card>

      <Dialog
        open={restoreTarget !== null}
        onClose={() => setRestoreTarget(null)}
        title={t('serviceDetail.restore')}
        description={
          restoreTarget
            ? t('serviceDetail.restoreConfirm', { id: restoreTarget.id.slice(0, 10) })
            : undefined
        }
        closeLabel={t('common.close')}
        footer={
          <>
            <Button variant="ghost" onClick={() => setRestoreTarget(null)}>
              {t('common.cancel')}
            </Button>
            <Button
              variant="danger"
              loading={busy === restoreTarget?.id}
              onClick={() => restoreTarget && void restore(restoreTarget)}
            >
              {t('serviceDetail.restore')}
            </Button>
          </>
        }
      >
        <Alert variant="warning">{t('serviceDetail.restoreWarning')}</Alert>
      </Dialog>

      <Dialog
        open={restoreNewTarget !== null}
        onClose={() => setRestoreNewTarget(null)}
        title={t('serviceDetail.restoreNew')}
        description={
          restoreNewTarget
            ? t('serviceDetail.restoreNewConfirm', { id: restoreNewTarget.id.slice(0, 10) })
            : undefined
        }
        closeLabel={t('common.close')}
        footer={
          <>
            <Button variant="ghost" onClick={() => setRestoreNewTarget(null)}>
              {t('common.cancel')}
            </Button>
            <Button
              loading={busy === `new-${restoreNewTarget?.id}`}
              onClick={() => restoreNewTarget && void restoreNew(restoreNewTarget)}
            >
              {t('serviceDetail.restoreNew')}
            </Button>
          </>
        }
      >
        <Alert variant="info">{t('serviceDetail.restoreNewHint')}</Alert>
      </Dialog>
    </>
  );
}
