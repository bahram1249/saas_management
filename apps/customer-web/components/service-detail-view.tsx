'use client';

import {
  ArrowRight,
  CheckCircle2,
  KeyRound,
  Layers,
  Play,
  Plus,
  RefreshCw,
  RotateCw,
  Settings2,
  Square,
  Trash2,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import type { ServiceSummary } from '@abarhost/contracts';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CodeValue,
  Dialog,
  EmptyState,
  FormField,
  Input,
  PageHeader,
  Select,
  StatusPill,
  toast,
} from '@abarhost/ui';
import { formatRelativeTime } from '@abarhost/localization';
import { useI18n } from '@abarhost/localization/react';
import { browserApi } from '@/lib/client-api';
import { errorText } from '@/lib/errors';

type VariableScope = 'PROJECT' | 'ENVIRONMENT' | 'SERVICE';

interface Variable {
  id: string;
  scope: VariableScope;
  scopeId: string;
  key: string;
  type: 'PLAIN' | 'SECRET' | 'REFERENCE';
  isProtected: boolean;
  value: string;
  masked: boolean;
  updatedAt: string;
}

export function ServiceDetailView({
  service,
  projectId,
  workspaceId,
  role,
}: {
  service: ServiceSummary;
  projectId: string;
  workspaceId: string;
  role: string;
}) {
  const { t, locale, dictionary } = useI18n();
  const router = useRouter();
  const dict = dictionary as unknown as Record<string, string>;
  const canManage = role !== 'VIEWER';

  const [scope, setScope] = useState<VariableScope>('SERVICE');
  const [variables, setVariables] = useState<Variable[]>([]);
  const [loadingVariables, setLoadingVariables] = useState(true);
  const [variableError, setVariableError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [keyInput, setKeyInput] = useState('');
  const [valueInput, setValueInput] = useState('');
  const [isSecret, setIsSecret] = useState(false);
  const [isProtected, setIsProtected] = useState(false);
  const [savingVariable, setSavingVariable] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Variable | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const scopeId =
    scope === 'SERVICE' ? service.id : scope === 'ENVIRONMENT' ? service.environmentId : projectId;

  async function loadVariables() {
    setLoadingVariables(true);
    setVariableError(null);
    try {
      const response = await browserApi.get<{ items: Variable[] }>(
        `/workspaces/${workspaceId}/variables?scope=${scope}&scopeId=${scopeId}`,
      );
      setVariables(response.items);
    } catch (error) {
      setVariableError(errorText(locale, error));
    } finally {
      setLoadingVariables(false);
    }
  }

  useEffect(() => {
    void loadVariables();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scope, scopeId]);

  const configOutOfSync = service.configVersion > service.appliedConfigVersion;
  useEffect(() => {
    if (service.runtimeStatus !== 'PROVISIONING' && !configOutOfSync) return;
    const timer = window.setInterval(() => router.refresh(), 4000);
    return () => window.clearInterval(timer);
  }, [service.runtimeStatus, configOutOfSync, router]);

  async function createVariable(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setVariableError(null);
    setSavingVariable(true);
    try {
      await browserApi.post(`/workspaces/${workspaceId}/variables`, {
        scope,
        scopeId,
        key: keyInput.trim().toUpperCase(),
        value: valueInput,
        type: isSecret ? 'SECRET' : 'PLAIN',
        isProtected,
      });
      toast.success(t('serviceDetail.variableCreated'));
      setCreateOpen(false);
      setKeyInput('');
      setValueInput('');
      setIsSecret(false);
      setIsProtected(false);
      await loadVariables();
      router.refresh();
    } catch (error) {
      setVariableError(errorText(locale, error));
    } finally {
      setSavingVariable(false);
    }
  }

  async function removeVariable() {
    if (!deleteTarget) return;
    setDeleting(true);
    setVariableError(null);
    try {
      await browserApi.delete(`/workspaces/${workspaceId}/variables/${deleteTarget.id}`);
      setDeleteTarget(null);
      await loadVariables();
      router.refresh();
    } catch (error) {
      setVariableError(errorText(locale, error));
    } finally {
      setDeleting(false);
    }
  }

  async function act(action: 'start' | 'stop' | 'restart' | 'apply-config') {
    setActionBusy(action);
    setActionError(null);
    try {
      await browserApi.post(
        `/workspaces/${workspaceId}/projects/${projectId}/services/${service.id}/${action}`,
        {},
      );
      toast.success(
        action === 'apply-config' ? t('serviceDetail.applyQueued') : t('services.actionQueued'),
      );
      window.setTimeout(() => router.refresh(), 2500);
    } catch (error) {
      setActionError(errorText(locale, error));
    } finally {
      setActionBusy(null);
    }
  }

  const configPending = configOutOfSync;

  return (
    <div className="space-y-6">
      <PageHeader
        title={service.name}
        description={service.image ?? undefined}
        breadcrumbs={[
          { label: t('common.dashboard'), href: '/dashboard' },
          { label: t('projects.title'), href: '/projects' },
          { label: t('projects.title'), href: `/projects/${projectId}` },
          { label: service.name },
        ]}
        actions={
          <>
            <Link href={`/projects/${projectId}`}>
              <Button variant="ghost" size="sm">
                <ArrowRight className="rtl:-scale-x-100" />
                {t('common.back')}
              </Button>
            </Link>
            {canManage &&
            (service.runtimeStatus === 'STOPPED' || service.runtimeStatus === 'FAILED') ? (
              <Button size="sm" loading={actionBusy === 'start'} onClick={() => void act('start')}>
                <Play />
                {t('services.start')}
              </Button>
            ) : null}
            {canManage && service.runtimeStatus === 'RUNNING' ? (
              <Button
                size="sm"
                variant="secondary"
                loading={actionBusy === 'stop'}
                onClick={() => void act('stop')}
              >
                <Square />
                {t('services.stop')}
              </Button>
            ) : null}
            {canManage ? (
              <Button
                size="sm"
                variant="secondary"
                loading={actionBusy === 'restart'}
                onClick={() => void act('restart')}
              >
                <RotateCw />
                {t('services.restart')}
              </Button>
            ) : null}
          </>
        }
      />

      {actionError ? <Alert variant="danger">{actionError}</Alert> : null}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle>{t('serviceDetail.overview')}</CardTitle>
            <StatusPill
              status={service.runtimeStatus}
              label={dict[`services.status.${service.runtimeStatus}`] ?? service.runtimeStatus}
            />
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="neutral">{service.environment.name}</Badge>
              <Badge tone="outline">{service.kind}</Badge>
              {service.internalPort ? (
                <bdi dir="ltr" className="font-mono text-xs text-ink-muted">
                  :{service.internalPort}
                </bdi>
              ) : null}
            </div>
            <CodeValue value={service.image ?? '—'} label={t('serviceDetail.image')} />
            <div className="grid gap-2 sm:grid-cols-2">
              <p className="text-xs text-ink-muted">
                {t('serviceDetail.resources')}:{' '}
                <bdi dir="ltr" className="font-mono text-ink">
                  {service.cpuMillicores}m / {service.memoryMb}MB
                </bdi>
              </p>
              <p className="text-xs text-ink-muted">
                {t('serviceDetail.container')}:{' '}
                <bdi dir="ltr" className="font-mono text-[11px] text-ink">
                  {service.containerId?.slice(0, 12) ?? '—'}
                </bdi>
              </p>
            </div>
            {service.lastError ? (
              <Alert variant="danger" title={t('services.runtimeError')}>
                <span dir="ltr">{service.lastError}</span>
              </Alert>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t('serviceDetail.configuration')}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-center justify-between text-xs text-ink-muted">
              <span>{t('serviceDetail.appliedVersion')}</span>
              <bdi dir="ltr" className="font-mono text-ink">
                {service.appliedConfigVersion} / {service.configVersion}
              </bdi>
            </div>
            {configPending ? (
              <>
                <Alert variant="warning">{t('serviceDetail.configPending')}</Alert>
                {canManage ? (
                  <Button
                    className="w-full"
                    loading={actionBusy === 'apply-config'}
                    onClick={() => void act('apply-config')}
                  >
                    <RefreshCw />
                    {t('serviceDetail.applyChanges')}
                  </Button>
                ) : null}
              </>
            ) : (
              <p className="flex items-center gap-2 text-xs text-success-ink">
                <CheckCircle2 className="size-4" />
                {t('serviceDetail.configApplied')}
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>{t('serviceDetail.variables')}</CardTitle>
            <p className="mt-1 text-xs text-ink-muted">{t('serviceDetail.variablesDesc')}</p>
          </div>
          <div className="flex items-center gap-2">
            <Select
              aria-label={t('serviceDetail.scope')}
              value={scope}
              onChange={(event) => setScope(event.target.value as VariableScope)}
              className="h-8 w-auto text-xs"
            >
              <option value="SERVICE">{t('serviceDetail.scopeService')}</option>
              <option value="ENVIRONMENT">{t('serviceDetail.scopeEnvironment')}</option>
              <option value="PROJECT">{t('serviceDetail.scopeProject')}</option>
            </Select>
            {canManage ? (
              <Button size="sm" variant="secondary" onClick={() => setCreateOpen(true)}>
                <Plus />
                {t('serviceDetail.addVariable')}
              </Button>
            ) : null}
          </div>
        </CardHeader>
        <CardContent className="space-y-3 pt-4">
          <p className="text-[11px] text-ink-muted">{t('serviceDetail.inheritedNote')}</p>
          {variableError ? <Alert variant="danger">{variableError}</Alert> : null}
          {loadingVariables ? (
            <p className="text-sm text-ink-muted">{t('common.loading')}</p>
          ) : variables.length === 0 ? (
            <EmptyState
              icon={KeyRound}
              title={t('serviceDetail.noVariables')}
              className="border-0 bg-transparent px-0 py-4"
            />
          ) : (
            <div className="divide-y divide-line">
              {variables.map((variable) => (
                <div
                  key={variable.id}
                  className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0 flex-1">
                    <p
                      className="flex flex-wrap items-center gap-1.5 font-mono text-xs text-ink"
                      dir="ltr"
                    >
                      {variable.key}
                      {variable.isProtected ? (
                        <Badge tone="warning">{t('serviceDetail.protected')}</Badge>
                      ) : null}
                      {variable.type === 'SECRET' ? (
                        <Badge tone="accent">{t('serviceDetail.secret')}</Badge>
                      ) : null}
                    </p>
                    <bdi
                      dir="ltr"
                      className="mt-1 block truncate font-mono text-[11px] text-ink-muted"
                    >
                      {variable.value}
                    </bdi>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-ink-faint">
                      {formatRelativeTime(variable.updatedAt, locale)}
                    </span>
                    {canManage ? (
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={t('serviceDetail.deleteVariable')}
                        onClick={() => setDeleteTarget(variable)}
                      >
                        <Trash2 className="text-danger" />
                      </Button>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t('serviceDetail.storage')}</CardTitle>
          <p className="text-xs text-ink-muted">{t('serviceDetail.storageDesc')}</p>
        </CardHeader>
        <CardContent>
          <EmptyState
            icon={Layers}
            title={t('serviceDetail.noVolumes')}
            description={t('serviceDetail.quotaUnsupported')}
            className="border-0 bg-transparent px-0 py-4"
          />
        </CardContent>
      </Card>

      <Dialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title={t('serviceDetail.addVariable')}
        description={t('serviceDetail.variablesDesc')}
        closeLabel={t('common.close')}
        footer={
          <>
            <Button variant="ghost" onClick={() => setCreateOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" form="create-variable-form" loading={savingVariable}>
              {t('common.create')}
            </Button>
          </>
        }
      >
        <form id="create-variable-form" onSubmit={createVariable} className="space-y-4">
          {variableError ? <Alert variant="danger">{variableError}</Alert> : null}
          <FormField label={t('serviceDetail.scope')} htmlFor="variable-scope">
            <Select
              id="variable-scope"
              value={scope}
              onChange={(event) => setScope(event.target.value as VariableScope)}
            >
              <option value="SERVICE">{t('serviceDetail.scopeService')}</option>
              <option value="ENVIRONMENT">{t('serviceDetail.scopeEnvironment')}</option>
              <option value="PROJECT">{t('serviceDetail.scopeProject')}</option>
            </Select>
          </FormField>
          <FormField label={t('serviceDetail.key')} htmlFor="variable-key" required>
            <Input
              id="variable-key"
              value={keyInput}
              onChange={(event) => setKeyInput(event.target.value.toUpperCase())}
              dir="ltr"
              className="font-mono text-xs"
              placeholder="DATABASE_URL"
              autoFocus
              required
            />
          </FormField>
          <FormField label={t('serviceDetail.value')} htmlFor="variable-value" required>
            <Input
              id="variable-value"
              type={isSecret ? 'password' : 'text'}
              value={valueInput}
              onChange={(event) => setValueInput(event.target.value)}
              dir="ltr"
              required
            />
          </FormField>
          <div className="flex flex-wrap gap-4 text-sm text-ink-soft">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={isSecret}
                onChange={(event) => setIsSecret(event.target.checked)}
                className="size-4 accent-[hsl(var(--accent))]"
              />
              {t('serviceDetail.secret')}
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={isProtected}
                onChange={(event) => setIsProtected(event.target.checked)}
                className="size-4 accent-[hsl(var(--accent))]"
              />
              {t('serviceDetail.protected')}
            </label>
          </div>
        </form>
      </Dialog>

      <Dialog
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title={t('serviceDetail.deleteVariable')}
        description={
          deleteTarget
            ? t('serviceDetail.deleteVariableConfirm', { key: deleteTarget.key })
            : undefined
        }
        closeLabel={t('common.close')}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleteTarget(null)}>
              {t('common.cancel')}
            </Button>
            <Button variant="danger" loading={deleting} onClick={() => void removeVariable()}>
              {t('common.delete')}
            </Button>
          </>
        }
      >
        {variableError ? <Alert variant="danger">{variableError}</Alert> : null}
      </Dialog>
    </div>
  );
}
