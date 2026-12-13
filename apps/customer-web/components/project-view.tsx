'use client';

import {
  FolderKanban,
  Layers,
  Play,
  Plus,
  RefreshCw,
  RotateCw,
  Settings,
  Square,
  Trash2,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import type {
  EnvironmentKind,
  ProjectDetail,
  ServiceSummary,
  ServiceTemplate,
  WorkspaceRole,
} from '@abarhost/contracts';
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
  statusTone,
  toast,
} from '@abarhost/ui';
import { formatDate } from '@abarhost/localization';
import { useI18n } from '@abarhost/localization/react';
import { browserApi } from '@/lib/client-api';
import { errorText } from '@/lib/errors';

function kindLabel(dictionary: Record<string, string>, kind: string): string {
  return dictionary[`projects.kind.${kind.toLowerCase()}`] ?? kind;
}

export function ProjectView({
  project,
  services,
  templates,
  role,
  workspaceId,
}: {
  project: ProjectDetail;
  services: ServiceSummary[];
  templates: ServiceTemplate[];
  role: WorkspaceRole;
  workspaceId: string;
}) {
  const { t, locale, dictionary } = useI18n();
  const router = useRouter();
  const dict = dictionary as unknown as Record<string, string>;
  const canManage = role !== 'VIEWER';

  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState('');
  const [kind, setKind] = useState<EnvironmentKind>('DEVELOPMENT');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<{ id: string; name: string } | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [serviceOpen, setServiceOpen] = useState(false);
  const [marketOpen, setMarketOpen] = useState(false);
  const [selectedTemplate, setSelectedTemplate] = useState<ServiceTemplate | null>(null);
  const [generatedCredentials, setGeneratedCredentials] = useState<{
    name: string;
    items: Array<{ key: string; value: string }>;
  } | null>(null);
  const [templateVersion, setTemplateVersion] = useState('');
  const [marketName, setMarketName] = useState('');
  const [marketCpu, setMarketCpu] = useState('250');
  const [marketMemory, setMarketMemory] = useState('256');
  const [marketError, setMarketError] = useState<string | null>(null);
  const [creatingMarket, setCreatingMarket] = useState(false);
  const [serviceName, setServiceName] = useState('');
  const [serviceImage, setServiceImage] = useState('nginxinc/nginx-unprivileged:alpine');
  const [serviceCpu, setServiceCpu] = useState('250');
  const [serviceMemory, setServiceMemory] = useState('256');
  const [servicePort, setServicePort] = useState('8080');
  const [serviceEnv, setServiceEnv] = useState(project.environments[0]?.id ?? '');
  const [serviceError, setServiceError] = useState<string | null>(null);
  const [creatingService, setCreatingService] = useState(false);

  const [actionServiceId, setActionServiceId] = useState<string | null>(null);
  const [serviceActionError, setServiceActionError] = useState<string | null>(null);
  const [deleteServiceTarget, setDeleteServiceTarget] = useState<ServiceSummary | null>(null);
  const [deletingService, setDeletingService] = useState(false);

  useEffect(() => {
    if (!services.some((service) => service.runtimeStatus === 'PROVISIONING')) return;
    const timer = window.setInterval(() => router.refresh(), 4000);
    return () => window.clearInterval(timer);
  }, [services, router]);

  function openTemplate(template: ServiceTemplate) {
    setSelectedTemplate(template);
    setTemplateVersion(template.parsedVersions[0]?.version ?? '');
    setMarketName(template.name);
    setMarketCpu(String(template.defaultCpuMillicores));
    setMarketMemory(String(template.defaultMemoryMb));
    setMarketError(null);
  }

  async function createFromTemplate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedTemplate) return;
    setMarketError(null);
    setCreatingMarket(true);
    try {
      const created = await browserApi.post<{
        credentials?: Array<{ key: string; value: string }>;
      }>(
        `/workspaces/${workspaceId}/projects/${project.id}/environments/${serviceEnv}/services/from-template`,
        {
          templateKey: selectedTemplate.key,
          version: templateVersion,
          name: marketName.trim(),
          cpuMillicores: Number(marketCpu),
          memoryMb: Number(marketMemory),
        },
      );
      if (created.credentials?.length) {
        setGeneratedCredentials({ name: marketName.trim(), items: created.credentials });
      }
      toast.success(t('market.created'));
      setMarketOpen(false);
      setSelectedTemplate(null);
      router.refresh();
    } catch (error) {
      setMarketError(errorText(locale, error));
    } finally {
      setCreatingMarket(false);
    }
  }

  async function createService(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setServiceError(null);
    setCreatingService(true);
    try {
      await browserApi.post(
        `/workspaces/${workspaceId}/projects/${project.id}/environments/${serviceEnv}/services`,
        {
          name: serviceName.trim(),
          kind: 'WEB_SERVER',
          image: serviceImage.trim(),
          cpuMillicores: Number(serviceCpu),
          memoryMb: Number(serviceMemory),
          internalPort: Number(servicePort) || undefined,
        },
      );
      toast.success(t('services.created'));
      setServiceOpen(false);
      setServiceName('');
      router.refresh();
    } catch (err) {
      setServiceError(errorText(locale, err));
    } finally {
      setCreatingService(false);
    }
  }

  async function actOnService(service: ServiceSummary, action: 'start' | 'stop' | 'restart') {
    setActionServiceId(service.id);
    setServiceActionError(null);
    try {
      await browserApi.post(
        `/workspaces/${workspaceId}/projects/${project.id}/services/${service.id}/${action}`,
        {},
      );
      toast.success(t('services.actionQueued'));
      window.setTimeout(() => router.refresh(), 2500);
    } catch (err) {
      setServiceActionError(errorText(locale, err));
    } finally {
      setActionServiceId(null);
    }
  }

  async function deleteService() {
    if (!deleteServiceTarget) return;
    setDeletingService(true);
    setServiceActionError(null);
    try {
      await browserApi.post(
        `/workspaces/${workspaceId}/projects/${project.id}/services/${deleteServiceTarget.id}/delete`,
        {},
      );
      toast.success(t('services.actionQueued'));
      setDeleteServiceTarget(null);
      window.setTimeout(() => router.refresh(), 2500);
    } catch (err) {
      setServiceActionError(errorText(locale, err));
    } finally {
      setDeletingService(false);
    }
  }

  async function createEnvironment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setPending(true);
    try {
      await browserApi.post(`/workspaces/${workspaceId}/projects/${project.id}/environments`, {
        name: name.trim(),
        kind,
      });
      setName('');
      setKind('DEVELOPMENT');
      setCreateOpen(false);
      router.refresh();
    } catch (err) {
      setError(errorText(locale, err));
    } finally {
      setPending(false);
    }
  }

  async function removeEnvironment() {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await browserApi.delete(
        `/workspaces/${workspaceId}/projects/${project.id}/environments/${deleteTarget.id}`,
      );
      setDeleteTarget(null);
      router.refresh();
    } catch (err) {
      setDeleteError(errorText(locale, err));
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={project.name}
        description={project.description ?? undefined}
        breadcrumbs={[
          { label: t('common.dashboard'), href: '/dashboard' },
          { label: t('projects.title'), href: '/projects' },
          { label: project.name },
        ]}
        actions={
          <>
            {canManage ? (
              <Link href={`/projects/${project.id}/settings`}>
                <Button variant="secondary">
                  <Settings />
                  {t('projects.settings')}
                </Button>
              </Link>
            ) : null}
            {canManage ? (
              <Button onClick={() => setCreateOpen(true)}>
                <Plus />
                {t('projects.addEnvironment')}
              </Button>
            ) : null}
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-line bg-surface px-4 py-3 text-xs text-ink-muted">
        <span className="font-medium text-ink">{t('projects.slugLabel')}:</span>
        <bdi
          dir="ltr"
          className="rounded bg-surface-2 px-1.5 py-0.5 font-mono text-[11px] text-ink-soft"
        >
          {project.slug}
        </bdi>
        <span aria-hidden>·</span>
        <span>{formatDate(project.createdAt, locale)}</span>
        <span aria-hidden>·</span>
        <span>
          {t('projects.environmentCount').replace('{count}', String(project.environments.length))}
        </span>
      </div>

      <section className="space-y-3">
        <div>
          <h2 className="text-sm font-semibold text-ink">{t('projects.environments')}</h2>
          <p className="mt-0.5 text-xs text-ink-muted">{t('projects.environmentsDesc')}</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {project.environments.map((environment) => (
            <Card key={environment.id}>
              <CardHeader className="flex-row items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="flex size-8 items-center justify-center rounded-lg bg-surface-2 text-ink-muted">
                    <Layers className="size-4" />
                  </span>
                  <div>
                    <CardTitle className="text-sm">{environment.name}</CardTitle>
                    <p className="mt-0.5 font-mono text-[11px] text-ink-faint" dir="ltr">
                      {environment.slug}
                    </p>
                  </div>
                </div>
                <Badge tone={statusTone[environment.kind] ?? 'neutral'}>
                  {kindLabel(dict, environment.kind)}
                </Badge>
              </CardHeader>
              <CardContent className="pb-4 pt-4">
                <p className="text-xs text-ink-muted">
                  {t('projects.serviceCount').replace('{count}', String(environment.serviceCount))}
                </p>
                {canManage ? (
                  <div className="mt-4 flex items-center justify-between border-t border-line pt-3">
                    <span className="text-[11px] text-ink-faint">
                      {environment.serviceCount === 0
                        ? t('common.empty')
                        : t('projects.envHasServices')}
                    </span>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-danger hover:bg-danger-soft hover:text-danger-ink"
                      disabled={environment.serviceCount > 0}
                      onClick={() => {
                        setDeleteError(null);
                        setDeleteTarget({ id: environment.id, name: environment.name });
                      }}
                    >
                      <Trash2 />
                      {t('projects.deleteEnvironment')}
                    </Button>
                  </div>
                ) : null}
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-semibold text-ink">{t('services.title')}</h2>
            <p className="mt-0.5 text-xs text-ink-muted">{t('services.subtitle')}</p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              aria-label={t('services.refresh')}
              onClick={() => router.refresh()}
            >
              <RefreshCw />
            </Button>
            {canManage ? (
              <>
                <Button variant="secondary" size="sm" onClick={() => setMarketOpen(true)}>
                  <Layers />
                  {t('market.open')}
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setServiceOpen(true)}>
                  <Plus />
                  {t('services.new')}
                </Button>
              </>
            ) : null}
          </div>
        </div>
        {serviceActionError ? <Alert variant="danger">{serviceActionError}</Alert> : null}
        {services.length === 0 ? (
          <EmptyState
            icon={FolderKanban}
            title={t('services.empty')}
            description={t('services.emptyDesc')}
            action={
              canManage ? (
                <Button size="sm" variant="secondary" onClick={() => setServiceOpen(true)}>
                  <Plus />
                  {t('services.new')}
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {services.map((service) => {
              const busy = actionServiceId === service.id;
              return (
                <Card key={service.id}>
                  <CardHeader className="gap-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <CardTitle className="truncate text-sm">
                          <Link
                            href={`/projects/${project.id}/services/${service.id}`}
                            className="transition-colors hover:text-accent-ink"
                          >
                            {service.name}
                          </Link>
                        </CardTitle>
                        <p
                          className="mt-0.5 truncate font-mono text-[10px] text-ink-faint"
                          dir="ltr"
                        >
                          {service.image}
                        </p>
                      </div>
                      <StatusPill
                        status={service.runtimeStatus}
                        label={
                          dict[`services.status.${service.runtimeStatus}`] ?? service.runtimeStatus
                        }
                      />
                    </div>
                    <div className="flex flex-wrap gap-1.5 text-[11px] text-ink-muted">
                      <Badge tone={statusTone[service.environment.kind] ?? 'neutral'}>
                        {service.environment.name}
                      </Badge>
                      <span>
                        {t('services.resources', {
                          cpu: service.cpuMillicores,
                          memory: service.memoryMb,
                        })}
                      </span>
                      {service.internalPort ? <span dir="ltr">:{service.internalPort}</span> : null}
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-3 pt-3">
                    <p className="text-[11px] text-ink-faint">
                      {service.server
                        ? t('services.onServer', { server: service.server.name })
                        : t('services.noServer')}
                    </p>
                    {service.lastError ? (
                      <p
                        className="rounded bg-danger-soft px-2 py-1 text-[11px] text-danger-ink"
                        dir="ltr"
                      >
                        {service.lastError}
                      </p>
                    ) : null}
                    {canManage ? (
                      <div className="flex flex-wrap items-center gap-1 border-t border-line pt-3">
                        {service.runtimeStatus === 'STOPPED' ||
                        service.runtimeStatus === 'FAILED' ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={busy}
                            onClick={() => void actOnService(service, 'start')}
                          >
                            <Play />
                            {t('services.start')}
                          </Button>
                        ) : (
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={busy || service.runtimeStatus === 'PROVISIONING'}
                            onClick={() => void actOnService(service, 'stop')}
                          >
                            <Square />
                            {t('services.stop')}
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={busy || service.runtimeStatus === 'PROVISIONING'}
                          onClick={() => void actOnService(service, 'restart')}
                        >
                          <RotateCw />
                          {t('services.restart')}
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-danger hover:bg-danger-soft"
                          onClick={() => {
                            setServiceActionError(null);
                            setDeleteServiceTarget(service);
                          }}
                        >
                          <Trash2 />
                          {t('services.delete')}
                        </Button>
                      </div>
                    ) : null}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </section>

      <Dialog
        open={createOpen}
        onClose={() => {
          setCreateOpen(false);
          setError(null);
        }}
        title={t('projects.createEnvironmentTitle')}
        description={t('projects.createEnvironmentDesc')}
        closeLabel={t('common.close')}
        footer={
          <>
            <Button variant="ghost" onClick={() => setCreateOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" form="create-environment-form" loading={pending}>
              {t('common.create')}
            </Button>
          </>
        }
      >
        <form id="create-environment-form" onSubmit={createEnvironment} className="space-y-4">
          {error ? <Alert variant="danger">{error}</Alert> : null}
          <FormField label={t('projects.environmentName')} htmlFor="env-name" required>
            <Input
              id="env-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder={t('projects.environmentNamePlaceholder')}
              autoFocus
              required
            />
          </FormField>
          <FormField label={t('projects.environmentKind')} htmlFor="env-kind" required>
            <Select
              id="env-kind"
              value={kind}
              onChange={(event) => setKind(event.target.value as EnvironmentKind)}
            >
              <option value="PRODUCTION">{t('projects.kind.production')}</option>
              <option value="STAGING">{t('projects.kind.staging')}</option>
              <option value="DEVELOPMENT">{t('projects.kind.development')}</option>
            </Select>
          </FormField>
        </form>
      </Dialog>

      <Dialog
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title={t('projects.deleteEnvironment')}
        description={
          deleteTarget
            ? t('projects.deleteEnvironmentConfirm').replace('{name}', deleteTarget.name)
            : undefined
        }
        closeLabel={t('common.close')}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleteTarget(null)}>
              {t('common.cancel')}
            </Button>
            <Button variant="danger" loading={deleting} onClick={() => void removeEnvironment()}>
              {t('common.delete')}
            </Button>
          </>
        }
      >
        {deleteError ? <Alert variant="danger">{deleteError}</Alert> : null}
      </Dialog>

      <Dialog
        open={marketOpen}
        onClose={() => setMarketOpen(false)}
        title={t('market.title')}
        description={t('market.desc')}
        closeLabel={t('common.close')}
        size="lg"
        footer={
          selectedTemplate ? (
            <>
              <Button variant="ghost" onClick={() => setSelectedTemplate(null)}>
                {t('common.back')}
              </Button>
              <Button type="submit" form="market-form" loading={creatingMarket}>
                {t('market.create')}
              </Button>
            </>
          ) : (
            <Button variant="ghost" onClick={() => setMarketOpen(false)}>
              {t('common.close')}
            </Button>
          )
        }
      >
        {selectedTemplate ? (
          <form id="market-form" onSubmit={createFromTemplate} className="space-y-4">
            {marketError ? <Alert variant="danger">{marketError}</Alert> : null}
            <Alert variant="info">
              {selectedTemplate.name} — {t('market.version')} {templateVersion}
            </Alert>
            <FormField label={t('market.version')} htmlFor="market-version" required>
              <Select
                id="market-version"
                value={templateVersion}
                onChange={(event) => setTemplateVersion(event.target.value)}
              >
                {selectedTemplate.parsedVersions.map((version) => (
                  <option key={version.version} value={version.version}>
                    {version.version}
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField label={t('services.name')} htmlFor="market-name" required>
              <Input
                id="market-name"
                value={marketName}
                onChange={(event) => setMarketName(event.target.value)}
                required
              />
            </FormField>
            <div className="grid gap-4 sm:grid-cols-3">
              <FormField label={t('services.environment')} htmlFor="market-env" required>
                <Select
                  id="market-env"
                  value={serviceEnv}
                  onChange={(event) => setServiceEnv(event.target.value)}
                >
                  {project.environments.map((environment) => (
                    <option key={environment.id} value={environment.id}>
                      {environment.name}
                    </option>
                  ))}
                </Select>
              </FormField>
              <FormField label={t('services.cpu')} htmlFor="market-cpu" required>
                <Input
                  id="market-cpu"
                  type="number"
                  min={100}
                  value={marketCpu}
                  onChange={(event) => setMarketCpu(event.target.value)}
                  dir="ltr"
                  required
                />
              </FormField>
              <FormField label={t('services.memory')} htmlFor="market-memory" required>
                <Input
                  id="market-memory"
                  type="number"
                  min={64}
                  value={marketMemory}
                  onChange={(event) => setMarketMemory(event.target.value)}
                  dir="ltr"
                  required
                />
              </FormField>
            </div>
            <p className="text-[11px] text-ink-muted">{t('services.advancedNote')}</p>
          </form>
        ) : templates.length === 0 ? (
          <p className="text-sm text-ink-muted">{t('market.empty')}</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {templates.map((template) => {
              const unavailable =
                template.configSchema.requiresDeployment === true ||
                Boolean(template.configSchema.volume);
              return (
                <button
                  key={template.id}
                  type="button"
                  disabled={unavailable}
                  onClick={() => openTemplate(template)}
                  className="flex flex-col rounded-xl border border-line p-4 text-start transition-colors hover:border-accent/40 hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-55"
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-ink">{template.name}</span>
                    <Badge tone={unavailable ? 'warning' : 'success'}>
                      {unavailable
                        ? template.configSchema.requiresDeployment
                          ? t('market.requiresDeployment')
                          : t('market.requiresStorage')
                        : template.category}
                    </Badge>
                  </span>
                  <span className="mt-1 text-xs leading-6 text-ink-muted">
                    {template.description}
                  </span>
                  {unavailable ? (
                    <span className="mt-2 text-[11px] text-warning-ink">
                      {t('market.unavailable')}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        )}
      </Dialog>
      <Dialog
        open={generatedCredentials !== null}
        onClose={() => setGeneratedCredentials(null)}
        title={t('market.credentialsTitle')}
        description={t('market.credentialsDesc')}
        closeLabel={t('common.close')}
        footer={
          <Button onClick={() => setGeneratedCredentials(null)}>
            {t('market.credentialsDone')}
          </Button>
        }
      >
        <div className="space-y-3">
          <Alert variant="warning">{t('market.credentialsWarning')}</Alert>
          {generatedCredentials?.items.map((item) => (
            <CodeValue key={item.key} label={item.key} value={item.value} />
          ))}
        </div>
      </Dialog>

      <Dialog
        open={serviceOpen}
        onClose={() => setServiceOpen(false)}
        title={t('services.createTitle')}
        description={t('services.createDesc')}
        closeLabel={t('common.close')}
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setServiceOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" form="create-service-form" loading={creatingService}>
              {t('services.createSubmit')}
            </Button>
          </>
        }
      >
        <form id="create-service-form" onSubmit={createService} className="space-y-4">
          {serviceError ? <Alert variant="danger">{serviceError}</Alert> : null}
          <Alert variant="info">{t('services.advancedNote')}</Alert>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label={t('services.name')} htmlFor="service-name" required>
              <Input
                id="service-name"
                value={serviceName}
                onChange={(event) => setServiceName(event.target.value)}
                placeholder={t('services.namePlaceholder')}
                autoFocus
                required
              />
            </FormField>
            <FormField label={t('services.environment')} htmlFor="service-env" required>
              <Select
                id="service-env"
                value={serviceEnv}
                onChange={(event) => setServiceEnv(event.target.value)}
              >
                {project.environments.map((environment) => (
                  <option key={environment.id} value={environment.id}>
                    {environment.name}
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField
              label={t('services.image')}
              htmlFor="service-image"
              hint={t('services.imageHint')}
              className="sm:col-span-2"
              required
            >
              <Input
                id="service-image"
                value={serviceImage}
                onChange={(event) => setServiceImage(event.target.value)}
                dir="ltr"
                className="font-mono text-xs"
                required
              />
            </FormField>
            <FormField label={t('services.cpu')} htmlFor="service-cpu" required>
              <Input
                id="service-cpu"
                type="number"
                min={100}
                max={32000}
                value={serviceCpu}
                onChange={(event) => setServiceCpu(event.target.value)}
                dir="ltr"
                required
              />
            </FormField>
            <FormField label={t('services.memory')} htmlFor="service-memory" required>
              <Input
                id="service-memory"
                type="number"
                min={64}
                value={serviceMemory}
                onChange={(event) => setServiceMemory(event.target.value)}
                dir="ltr"
                required
              />
            </FormField>
            <FormField label={t('services.port')} htmlFor="service-port">
              <Input
                id="service-port"
                type="number"
                min={1}
                max={65535}
                value={servicePort}
                onChange={(event) => setServicePort(event.target.value)}
                dir="ltr"
              />
            </FormField>
          </div>
        </form>
      </Dialog>

      <Dialog
        open={deleteServiceTarget !== null}
        onClose={() => setDeleteServiceTarget(null)}
        title={t('services.delete')}
        description={
          deleteServiceTarget
            ? t('services.deleteConfirm', { name: deleteServiceTarget.name })
            : undefined
        }
        closeLabel={t('common.close')}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleteServiceTarget(null)}>
              {t('common.cancel')}
            </Button>
            <Button variant="danger" loading={deletingService} onClick={() => void deleteService()}>
              {t('common.delete')}
            </Button>
          </>
        }
      >
        {serviceActionError ? <Alert variant="danger">{serviceActionError}</Alert> : null}
      </Dialog>
    </div>
  );
}
