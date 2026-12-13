'use client';

import {
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  FileText,
  Folder,
  Globe2,
  KeyRound,
  Layers,
  Maximize2,
  Play,
  Plus,
  RefreshCw,
  Rocket,
  RotateCw,
  Save,
  Settings2,
  Square,
  Trash2,
  Upload,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import type { ServiceSummary } from '@abarhost/contracts';

type Domain = {
  id: string;
  fqdn: string;
  status: 'PENDING_VERIFICATION' | 'VERIFIED' | 'ACTIVE' | 'FAILED';
  serviceId: string | null;
  verifiedAt: string | null;
  verification: { type: 'TXT'; name: string; value: string };
  certificate: {
    status: string;
    issuer: string | null;
    expiresAt: string | null;
    lastError: string | null;
  } | null;
};

type VolumeFile = {
  name: string;
  isDir: boolean;
  size: number;
  modified: string;
};

type VolumeFileOperation = {
  id: string;
  status: string;
  result?: { entries?: VolumeFile[]; contentBase64?: string; size?: number } | null;
  errorMessage?: string | null;
};

type Deployment = {
  id: string;
  version: string;
  status: string;
  buildLog?: string | null;
  errorCode?: string | null;
  errorMessage?: string | null;
  createdAt: string;
  finishedAt?: string | null;
  artifact?: { imageRef?: string | null; imageDigest?: string | null } | null;
};

type Volume = {
  id: string;
  name: string;
  sizeMb: number;
  usedMb: number;
  mountPath: string | null;
  readOnly: boolean;
  status: 'CREATING' | 'READY' | 'EXPANDING' | 'DELETING' | 'FAILED';
  quotaBackend: string | null;
  serviceId: string | null;
  createdAt: string;
};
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
import { formatBytes, formatRelativeTime } from '@abarhost/localization';
import { useI18n } from '@abarhost/localization/react';
import { browserApi } from '@/lib/client-api';
import { errorText } from '@/lib/errors';
import { ServiceObservability } from './service-observability';
import { ServiceBackups } from './service-backups';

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
  const canAdminister = role === 'OWNER' || role === 'ADMIN';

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
  const [volumes, setVolumes] = useState<Volume[]>([]);
  const [volumeError, setVolumeError] = useState<string | null>(null);
  const [volumeOpen, setVolumeOpen] = useState(false);
  const [volumeName, setVolumeName] = useState('');
  const [volumeSize, setVolumeSize] = useState('1024');
  const [volumeMount, setVolumeMount] = useState('/data');
  const [savingVolume, setSavingVolume] = useState(false);
  const [volumeActionId, setVolumeActionId] = useState<string | null>(null);
  const [deleteVolumeTarget, setDeleteVolumeTarget] = useState<Volume | null>(null);
  const [domains, setDomains] = useState<Domain[]>([]);
  const [domainError, setDomainError] = useState<string | null>(null);
  const [domainOpen, setDomainOpen] = useState(false);
  const [domainName, setDomainName] = useState('');
  const [savingDomain, setSavingDomain] = useState(false);
  const [domainActionId, setDomainActionId] = useState<string | null>(null);
  const [exposureSaving, setExposureSaving] = useState(false);
  const [exposureError, setExposureError] = useState<string | null>(null);
  const [certificateDomain, setCertificateDomain] = useState<Domain | null>(null);
  const [certificatePem, setCertificatePem] = useState('');
  const [certificateKey, setCertificateKey] = useState('');
  const [certificateError, setCertificateError] = useState<string | null>(null);
  const [certificateSaving, setCertificateSaving] = useState(false);
  const [deleteDomainTarget, setDeleteDomainTarget] = useState<Domain | null>(null);
  const [fileVolume, setFileVolume] = useState<Volume | null>(null);
  const [filePath, setFilePath] = useState('');
  const [fileEntries, setFileEntries] = useState<VolumeFile[]>([]);
  const [fileLoading, setFileLoading] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<string | null>(null);
  const [fileContent, setFileContent] = useState('');
  const [fileSaving, setFileSaving] = useState(false);
  const [confirmDeleteFile, setConfirmDeleteFile] = useState(false);
  const [deployments, setDeployments] = useState<Deployment[]>([]);
  const [deployFile, setDeployFile] = useState<File | null>(null);
  const [deploying, setDeploying] = useState(false);
  const [deployError, setDeployError] = useState<string | null>(null);
  const [deploymentLog, setDeploymentLog] = useState<Deployment | null>(null);
  const [rollingBack, setRollingBack] = useState<string | null>(null);
  const [resizeVolumeTarget, setResizeVolumeTarget] = useState<Volume | null>(null);
  const [resizeSize, setResizeSize] = useState('');
  const [resizing, setResizing] = useState(false);
  const quotaSupported =
    service.server?.volumeQuotaBackend === 'loopback-ext4' ||
    service.server?.volumeQuotaBackend === 'xfs-project';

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

  async function loadVolumes() {
    try {
      const response = await browserApi.get<{ items: Volume[] }>(
        `/workspaces/${workspaceId}/volumes?serviceId=${service.id}`,
      );
      setVolumes(response.items);
    } catch (error) {
      setVolumeError(errorText(locale, error));
    }
  }

  async function loadDeployments() {
    try {
      const response = await browserApi.get<{ items: Deployment[] }>(
        `/workspaces/${workspaceId}/projects/${projectId}/services/${service.id}/deployments`,
      );
      setDeployments(response.items);
    } catch (error) {
      setDeployError(errorText(locale, error));
    }
  }

  async function loadDomains() {
    try {
      const response = await browserApi.get<{ items: Domain[] }>(
        `/workspaces/${workspaceId}/domains`,
      );
      setDomains(response.items.filter((domain) => domain.serviceId === service.id));
    } catch (error) {
      setDomainError(errorText(locale, error));
    }
  }

  useEffect(() => {
    void loadVariables();
    void loadDomains();
    void loadDeployments();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scope, scopeId, service.id]);

  useEffect(() => {
    void loadVolumes();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [service.id]);

  useEffect(() => {
    if (!volumes.some((volume) => ['CREATING', 'DELETING', 'EXPANDING'].includes(volume.status)))
      return;
    const timer = window.setInterval(() => {
      void loadVolumes();
      router.refresh();
    }, 4000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [volumes, router]);

  useEffect(() => {
    if (
      !deployments.some((deployment) =>
        ['QUEUED', 'UPLOADING', 'BUILDING', 'STARTING', 'VERIFYING'].includes(deployment.status),
      )
    ) {
      return;
    }
    const timer = window.setInterval(() => {
      void loadDeployments();
      router.refresh();
    }, 4000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deployments, router]);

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

  async function createVolume(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setVolumeError(null);
    setSavingVolume(true);
    try {
      await browserApi.post(`/workspaces/${workspaceId}/volumes`, {
        serviceId: service.id,
        name: volumeName.trim(),
        sizeMb: Number(volumeSize),
        mountPath: volumeMount.trim(),
      });
      toast.success(t('serviceDetail.volumeCreated'));
      setVolumeOpen(false);
      setVolumeName('');
      await loadVolumes();
      router.refresh();
    } catch (error) {
      setVolumeError(errorText(locale, error));
    } finally {
      setSavingVolume(false);
    }
  }

  async function detachVolume(volume: Volume) {
    setVolumeActionId(volume.id);
    setVolumeError(null);
    try {
      await browserApi.post(`/workspaces/${workspaceId}/volumes/${volume.id}/detach`, {});
      toast.success(t('serviceDetail.detached'));
      await loadVolumes();
      router.refresh();
    } catch (error) {
      setVolumeError(errorText(locale, error));
    } finally {
      setVolumeActionId(null);
    }
  }

  async function uploadDeployment() {
    if (!deployFile) return;
    setDeploying(true);
    setDeployError(null);
    try {
      const bytes = new Uint8Array(await deployFile.arrayBuffer());
      let binary = '';
      for (let offset = 0; offset < bytes.length; offset += 0x8000) {
        binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
      }
      await browserApi.post(
        `/workspaces/${workspaceId}/projects/${projectId}/services/${service.id}/deployments`,
        { sourceBase64: btoa(binary), sourceName: deployFile.name },
      );
      toast.success(t('serviceDetail.deploymentQueued'));
      setDeployFile(null);
      await loadDeployments();
      router.refresh();
    } catch (error) {
      setDeployError(errorText(locale, error));
    } finally {
      setDeploying(false);
    }
  }

  async function rollbackDeployment(deployment: Deployment) {
    setRollingBack(deployment.id);
    setDeployError(null);
    try {
      await browserApi.post(
        `/workspaces/${workspaceId}/projects/${projectId}/services/${service.id}/deployments/${deployment.id}/rollback`,
        {},
      );
      toast.success(t('serviceDetail.rollbackQueued'));
      await loadDeployments();
      router.refresh();
    } catch (error) {
      setDeployError(errorText(locale, error));
    } finally {
      setRollingBack(null);
    }
  }

  async function createDomain(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSavingDomain(true);
    setDomainError(null);
    try {
      await browserApi.post(`/workspaces/${workspaceId}/domains`, {
        fqdn: domainName.trim().toLowerCase(),
        serviceId: service.id,
      });
      toast.success(t('serviceDetail.domainCreated'));
      setDomainOpen(false);
      setDomainName('');
      await loadDomains();
      router.refresh();
    } catch (error) {
      setDomainError(errorText(locale, error));
    } finally {
      setSavingDomain(false);
    }
  }

  async function toggleExposure() {
    setExposureSaving(true);
    setExposureError(null);
    try {
      await browserApi.patch(
        `/workspaces/${workspaceId}/projects/${projectId}/services/${service.id}/exposure`,
        { publiclyExposed: !service.publiclyExposed },
      );
      toast.success(
        service.publiclyExposed
          ? t('serviceDetail.routingDisabled')
          : t('serviceDetail.routingEnabled'),
      );
      router.refresh();
    } catch (error) {
      setExposureError(errorText(locale, error));
    } finally {
      setExposureSaving(false);
    }
  }

  async function issueCertificate(domain: Domain) {
    setDomainActionId(domain.id);
    try {
      await browserApi.post(`/workspaces/${workspaceId}/domains/${domain.id}/certificate`, {});
      toast.success(t('serviceDetail.certificateIssued'));
      await loadDomains();
      router.refresh();
    } catch (error) {
      toast.error(errorText(locale, error));
    } finally {
      setDomainActionId(null);
    }
  }

  async function uploadCertificate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!certificateDomain) return;
    setCertificateSaving(true);
    setCertificateError(null);
    try {
      await browserApi.post(
        `/workspaces/${workspaceId}/domains/${certificateDomain.id}/certificate/custom`,
        { certPem: certificatePem.trim(), keyPem: certificateKey.trim() },
      );
      toast.success(t('serviceDetail.certificateUploaded'));
      setCertificateDomain(null);
      setCertificatePem('');
      setCertificateKey('');
      await loadDomains();
      router.refresh();
    } catch (error) {
      setCertificateError(errorText(locale, error));
    } finally {
      setCertificateSaving(false);
    }
  }

  async function verifyDomain(domain: Domain) {
    setDomainActionId(domain.id);
    setDomainError(null);
    try {
      await browserApi.post(`/workspaces/${workspaceId}/domains/${domain.id}/verify`, {});
      toast.success(t('serviceDetail.domainVerified'));
      await loadDomains();
      router.refresh();
    } catch (error) {
      setDomainError(errorText(locale, error));
    } finally {
      setDomainActionId(null);
    }
  }

  async function deleteDomain() {
    if (!deleteDomainTarget) return;
    setDomainActionId(deleteDomainTarget.id);
    setDomainError(null);
    try {
      await browserApi.delete(`/workspaces/${workspaceId}/domains/${deleteDomainTarget.id}`);
      toast.success(t('serviceDetail.domainDeleted'));
      setDeleteDomainTarget(null);
      await loadDomains();
      router.refresh();
    } catch (error) {
      setDomainError(errorText(locale, error));
    } finally {
      setDomainActionId(null);
    }
  }

  function fileUrl(volumeId: string, suffix: string) {
    return `/workspaces/${workspaceId}/volumes/${volumeId}/files${suffix}`;
  }

  async function waitFileOperation(volumeId: string, operationId: string) {
    for (let attempt = 0; attempt < 30; attempt += 1) {
      const operation = await browserApi.get<VolumeFileOperation>(
        fileUrl(volumeId, `/operations/${operationId}`),
      );
      if (operation.status === 'SUCCEEDED') return operation;
      if (operation.status === 'FAILED') {
        throw new Error(operation.errorMessage || t('serviceDetail.fileOperationFailed'));
      }
      await new Promise((resolve) => window.setTimeout(resolve, 600));
    }
    throw new Error(t('serviceDetail.fileOperationTimeout'));
  }

  async function loadVolumeFiles(volume: Volume, path: string) {
    setFileLoading(true);
    setFileError(null);
    setSelectedFile(null);
    setFileContent('');
    try {
      const operation = await browserApi.get<VolumeFileOperation>(
        fileUrl(volume.id, `?path=${encodeURIComponent(path)}`),
      );
      const done = await waitFileOperation(volume.id, operation.id);
      setFileEntries(done.result?.entries ?? []);
      setFilePath(path);
    } catch (error) {
      setFileError(error instanceof Error ? error.message : t('serviceDetail.fileOperationFailed'));
    } finally {
      setFileLoading(false);
    }
  }

  function openFileBrowser(volume: Volume) {
    setFileVolume(volume);
    setFileEntries([]);
    setFilePath('');
    void loadVolumeFiles(volume, '');
  }

  async function openVolumeFile(volume: Volume, entry: VolumeFile) {
    if (entry.isDir) {
      await loadVolumeFiles(volume, filePath ? `${filePath}/${entry.name}` : entry.name);
      return;
    }
    setFileLoading(true);
    setFileError(null);
    try {
      const path = filePath ? `${filePath}/${entry.name}` : entry.name;
      const operation = await browserApi.get<VolumeFileOperation>(
        fileUrl(volume.id, `/download?path=${encodeURIComponent(path)}`),
      );
      const done = await waitFileOperation(volume.id, operation.id);
      const bytes = Uint8Array.from(atob(done.result?.contentBase64 ?? ''), (char) =>
        char.charCodeAt(0),
      );
      if (bytes.includes(0)) {
        throw new Error(t('serviceDetail.fileBinary'));
      }
      setSelectedFile(path);
      setFileContent(new TextDecoder().decode(bytes));
      setConfirmDeleteFile(false);
    } catch (error) {
      setFileError(error instanceof Error ? error.message : t('serviceDetail.fileOperationFailed'));
    } finally {
      setFileLoading(false);
    }
  }

  async function saveVolumeFile() {
    if (!fileVolume || !selectedFile) return;
    setFileSaving(true);
    setFileError(null);
    try {
      const bytes = new TextEncoder().encode(fileContent);
      const base64 = btoa(String.fromCharCode(...bytes));
      const operation = await browserApi.post<VolumeFileOperation>(fileUrl(fileVolume.id, ''), {
        path: selectedFile,
        contentBase64: base64,
      });
      await waitFileOperation(fileVolume.id, operation.id);
      toast.success(t('serviceDetail.fileSaved'));
      await loadVolumeFiles(fileVolume, filePath);
    } catch (error) {
      setFileError(error instanceof Error ? error.message : t('serviceDetail.fileOperationFailed'));
    } finally {
      setFileSaving(false);
    }
  }

  async function deleteVolumeFile() {
    if (!fileVolume || !selectedFile) return;
    setFileSaving(true);
    setFileError(null);
    try {
      const operation = await browserApi.delete<VolumeFileOperation>(
        fileUrl(fileVolume.id, `?path=${encodeURIComponent(selectedFile)}`),
      );
      await waitFileOperation(fileVolume.id, operation.id);
      toast.success(t('serviceDetail.fileDeleted'));
      setConfirmDeleteFile(false);
      await loadVolumeFiles(fileVolume, filePath);
    } catch (error) {
      setFileError(error instanceof Error ? error.message : t('serviceDetail.fileOperationFailed'));
    } finally {
      setFileSaving(false);
    }
  }

  async function uploadVolumeFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !fileVolume) return;
    if (file.size > 1024 * 1024) {
      setFileError(t('serviceDetail.fileTooLarge'));
      return;
    }
    setFileSaving(true);
    setFileError(null);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      let binary = '';
      for (const byte of bytes) binary += String.fromCharCode(byte);
      const path = filePath ? `${filePath}/${file.name}` : file.name;
      const operation = await browserApi.post<VolumeFileOperation>(fileUrl(fileVolume.id, ''), {
        path,
        contentBase64: btoa(binary),
      });
      await waitFileOperation(fileVolume.id, operation.id);
      toast.success(t('serviceDetail.fileUploaded'));
      await loadVolumeFiles(fileVolume, filePath);
    } catch (error) {
      setFileError(error instanceof Error ? error.message : t('serviceDetail.fileOperationFailed'));
    } finally {
      setFileSaving(false);
    }
  }

  async function resizeVolume() {
    if (!resizeVolumeTarget) return;
    setResizing(true);
    setVolumeError(null);
    try {
      await browserApi.post(`/workspaces/${workspaceId}/volumes/${resizeVolumeTarget.id}/resize`, {
        sizeMb: Number(resizeSize),
      });
      toast.success(t('serviceDetail.volumeResized'));
      setResizeVolumeTarget(null);
      window.setTimeout(() => {
        void loadVolumes();
        router.refresh();
      }, 2500);
    } catch (error) {
      setVolumeError(errorText(locale, error));
    } finally {
      setResizing(false);
    }
  }

  async function deleteVolume() {
    if (!deleteVolumeTarget) return;
    setVolumeActionId(deleteVolumeTarget.id);
    setVolumeError(null);
    try {
      await browserApi.delete(`/workspaces/${workspaceId}/volumes/${deleteVolumeTarget.id}`);
      toast.success(t('services.actionQueued'));
      setDeleteVolumeTarget(null);
      window.setTimeout(() => {
        void loadVolumes();
        router.refresh();
      }, 2500);
    } catch (error) {
      setVolumeError(errorText(locale, error));
    } finally {
      setVolumeActionId(null);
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
        <CardHeader className="flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>{t('serviceDetail.volumes')}</CardTitle>
            <p className="mt-1 text-xs text-ink-muted">{t('serviceDetail.volumesDesc')}</p>
          </div>
          {canManage && quotaSupported ? (
            <Button size="sm" variant="secondary" onClick={() => setVolumeOpen(true)}>
              <Plus />
              {t('serviceDetail.addVolume')}
            </Button>
          ) : null}
        </CardHeader>
        <CardContent className="space-y-3 pt-4">
          {volumeError ? <Alert variant="danger">{volumeError}</Alert> : null}
          {!quotaSupported ? (
            <Alert variant="warning">{t('serviceDetail.quotaUnsupported')}</Alert>
          ) : null}
          {volumes.length === 0 ? (
            <EmptyState
              icon={Layers}
              title={t('serviceDetail.noVolumes')}
              description={quotaSupported ? t('serviceDetail.volumesDesc') : undefined}
              className="border-0 bg-transparent px-0 py-4"
            />
          ) : (
            <div className="divide-y divide-line">
              {volumes.map((volume) => (
                <div
                  key={volume.id}
                  className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-ink">
                      {volume.name}
                      <StatusPill
                        status={volume.status}
                        label={dict[`serviceDetail.volumeStatus.${volume.status}`] ?? volume.status}
                      />
                      {!volume.serviceId ? (
                        <Badge tone="neutral">{t('serviceDetail.detached')}</Badge>
                      ) : null}
                    </p>
                    <p className="mt-1 flex flex-wrap gap-2 text-[11px] text-ink-muted">
                      <bdi dir="ltr" className="font-mono">
                        {volume.sizeMb} MB
                      </bdi>
                      {volume.mountPath ? (
                        <bdi dir="ltr" className="font-mono">
                          {volume.mountPath}
                        </bdi>
                      ) : null}
                    </p>
                  </div>
                  {canManage ? (
                    <div className="flex flex-wrap gap-1">
                      {volume.status === 'READY' ? (
                        <Button size="sm" variant="ghost" onClick={() => openFileBrowser(volume)}>
                          <Folder />
                          {t('serviceDetail.browseFiles')}
                        </Button>
                      ) : null}
                      {volume.serviceId ? (
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={volumeActionId === volume.id || volume.status !== 'READY'}
                          onClick={() => void detachVolume(volume)}
                        >
                          {t('serviceDetail.detachVolume')}
                        </Button>
                      ) : (
                        <>
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={volumeActionId === volume.id || volume.status !== 'READY'}
                            onClick={() => {
                              setResizeVolumeTarget(volume);
                              setResizeSize(String(volume.sizeMb * 2));
                            }}
                          >
                            <Maximize2 />
                            {t('serviceDetail.resizeVolume')}
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-danger hover:bg-danger-soft"
                            disabled={volumeActionId === volume.id}
                            onClick={() => setDeleteVolumeTarget(volume)}
                          >
                            <Trash2 />
                            {t('serviceDetail.deleteVolume')}
                          </Button>
                        </>
                      )}
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          )}
          {configOutOfSync ? (
            <p className="text-[11px] text-warning-ink">{t('serviceDetail.configPending')}</p>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>{t('serviceDetail.domains')}</CardTitle>
            <p className="mt-1 text-xs text-ink-muted">{t('serviceDetail.domainsDesc')}</p>
          </div>
          {canManage ? (
            <Button size="sm" variant="secondary" onClick={() => setDomainOpen(true)}>
              <Plus />
              {t('serviceDetail.addDomain')}
            </Button>
          ) : null}
        </CardHeader>
        <CardContent className="space-y-3 pt-4">
          {domainError ? <Alert variant="danger">{domainError}</Alert> : null}
          {exposureError ? <Alert variant="danger">{exposureError}</Alert> : null}
          <div className="flex flex-col gap-3 rounded-lg border border-line bg-surface-muted p-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-medium text-ink">{t('serviceDetail.publicRouting')}</p>
              <p className="mt-1 text-[11px] leading-5 text-ink-muted">
                {service.publiclyExposed
                  ? t('serviceDetail.publicRoutingOn')
                  : t('serviceDetail.publicRoutingOff')}
              </p>
            </div>
            {canManage ? (
              <Button
                size="sm"
                variant={service.publiclyExposed ? 'secondary' : 'primary'}
                loading={exposureSaving}
                onClick={() => void toggleExposure()}
              >
                {service.publiclyExposed
                  ? t('serviceDetail.disableRouting')
                  : t('serviceDetail.enableRouting')}
              </Button>
            ) : (
              <Badge tone={service.publiclyExposed ? 'success' : 'neutral'}>
                {service.publiclyExposed
                  ? t('serviceDetail.publicRoutingOn')
                  : t('serviceDetail.publicRoutingOff')}
              </Badge>
            )}
          </div>
          {domains.length === 0 ? (
            <EmptyState
              icon={Globe2}
              title={t('serviceDetail.noDomains')}
              description={t('serviceDetail.domainsDesc')}
              className="border-0 bg-transparent px-0 py-4"
            />
          ) : (
            <div className="divide-y divide-line">
              {domains.map((domain) => (
                <div key={domain.id} className="space-y-2 py-3 first:pt-0 last:pb-0">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-ink">
                        <bdi dir="ltr" className="font-mono">
                          {domain.fqdn}
                        </bdi>
                        <StatusPill
                          status={domain.status}
                          label={
                            dict[`serviceDetail.domainStatus.${domain.status}`] ?? domain.status
                          }
                        />
                      </p>
                      <p className="mt-1 flex flex-wrap gap-2 text-[11px] text-ink-muted">
                        <span>{t(`serviceDetail.domainStatus.${domain.status}`)}</span>
                        {domain.verifiedAt ? (
                          <span>
                            {t('serviceDetail.verifiedAt', {
                              date: formatRelativeTime(domain.verifiedAt, locale),
                            })}
                          </span>
                        ) : null}
                        {domain.certificate ? (
                          <span dir="ltr" className="font-mono">
                            TLS: {domain.certificate.status}
                          </span>
                        ) : null}
                      </p>
                    </div>
                    {canManage || canAdminister ? (
                      <div className="flex flex-wrap gap-1">
                        {canManage && domain.status === 'PENDING_VERIFICATION' ? (
                          <Button
                            size="sm"
                            variant="secondary"
                            loading={domainActionId === domain.id}
                            onClick={() => void verifyDomain(domain)}
                          >
                            {t('serviceDetail.verifyDomain')}
                          </Button>
                        ) : null}
                        {canManage && domain.status !== 'PENDING_VERIFICATION' ? (
                          <Button
                            size="sm"
                            variant="secondary"
                            loading={domainActionId === domain.id}
                            onClick={() => void issueCertificate(domain)}
                          >
                            {domain.certificate
                              ? t('serviceDetail.renewCertificate')
                              : t('serviceDetail.issueCertificate')}
                          </Button>
                        ) : null}
                        {canAdminister && domain.status !== 'PENDING_VERIFICATION' ? (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              setCertificateError(null);
                              setCertificateDomain(domain);
                            }}
                          >
                            {t('serviceDetail.customCertificate')}
                          </Button>
                        ) : null}
                        {canAdminister ? (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-danger hover:bg-danger-soft"
                            disabled={domainActionId === domain.id}
                            onClick={() => setDeleteDomainTarget(domain)}
                          >
                            <Trash2 />
                            {t('common.delete')}
                          </Button>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                  {domain.status === 'PENDING_VERIFICATION' ? (
                    <div className="space-y-2 rounded-lg border border-line bg-surface-muted p-3">
                      <p className="text-[11px] leading-6 text-ink-muted">
                        {t('serviceDetail.domainDnsHint')}
                      </p>
                      <CodeValue
                        label={t('serviceDetail.domainRecordName')}
                        value={domain.verification.name}
                      />
                      <CodeValue
                        label={t('serviceDetail.domainRecordValue')}
                        value={domain.verification.value}
                      />
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          )}
          <p className="text-[11px] text-ink-muted">{t('serviceDetail.domainRoutingHint')}</p>
        </CardContent>
      </Card>

      <ServiceObservability
        serviceId={service.id}
        projectId={projectId}
        workspaceId={workspaceId}
        canManage={canManage}
      />

      <ServiceBackups
        serviceId={service.id}
        projectId={projectId}
        workspaceId={workspaceId}
        canManage={canManage}
        canAdminister={canAdminister}
      />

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

      <Dialog
        open={volumeOpen}
        onClose={() => setVolumeOpen(false)}
        title={t('serviceDetail.addVolume')}
        description={t('serviceDetail.volumesDesc')}
        closeLabel={t('common.close')}
        footer={
          <>
            <Button variant="ghost" onClick={() => setVolumeOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" form="create-volume-form" loading={savingVolume}>
              {t('serviceDetail.createVolume')}
            </Button>
          </>
        }
      >
        <form id="create-volume-form" onSubmit={createVolume} className="space-y-4">
          {volumeError ? <Alert variant="danger">{volumeError}</Alert> : null}
          <FormField label={t('serviceDetail.volumeName')} htmlFor="volume-name" required>
            <Input
              id="volume-name"
              value={volumeName}
              onChange={(event) => setVolumeName(event.target.value.toLowerCase())}
              placeholder="data"
              dir="ltr"
              className="font-mono text-xs"
              required
            />
          </FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label={t('serviceDetail.volumeSize')} htmlFor="volume-size" required>
              <Input
                id="volume-size"
                type="number"
                min={64}
                value={volumeSize}
                onChange={(event) => setVolumeSize(event.target.value)}
                dir="ltr"
                required
              />
            </FormField>
            <FormField label={t('serviceDetail.mountPath')} htmlFor="volume-mount" required>
              <Input
                id="volume-mount"
                value={volumeMount}
                onChange={(event) => setVolumeMount(event.target.value)}
                dir="ltr"
                className="font-mono text-xs"
                required
              />
            </FormField>
          </div>
        </form>
      </Dialog>

      <Dialog
        open={certificateDomain !== null}
        onClose={() => setCertificateDomain(null)}
        title={t('serviceDetail.customCertificate')}
        description={t('serviceDetail.customCertificateDesc')}
        closeLabel={t('common.close')}
        footer={
          <>
            <Button variant="ghost" onClick={() => setCertificateDomain(null)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" form="custom-certificate-form" loading={certificateSaving}>
              {t('serviceDetail.uploadCertificate')}
            </Button>
          </>
        }
      >
        <form id="custom-certificate-form" onSubmit={uploadCertificate} className="space-y-4">
          {certificateError ? <Alert variant="danger">{certificateError}</Alert> : null}
          <FormField label={t('serviceDetail.certificatePem')} htmlFor="certificate-pem" required>
            <textarea
              id="certificate-pem"
              dir="ltr"
              className="min-h-32 w-full rounded-lg border border-line bg-surface p-2 font-mono text-[11px] text-ink"
              value={certificatePem}
              onChange={(event) => setCertificatePem(event.target.value)}
              placeholder="-----BEGIN CERTIFICATE-----"
            />
          </FormField>
          <FormField label={t('serviceDetail.privateKeyPem')} htmlFor="private-key-pem" required>
            <textarea
              id="private-key-pem"
              dir="ltr"
              className="min-h-32 w-full rounded-lg border border-line bg-surface p-2 font-mono text-[11px] text-ink"
              value={certificateKey}
              onChange={(event) => setCertificateKey(event.target.value)}
              placeholder="-----BEGIN PRIVATE KEY-----"
            />
          </FormField>
        </form>
      </Dialog>

      <Dialog
        open={deploymentLog !== null}
        onClose={() => setDeploymentLog(null)}
        title={
          deploymentLog
            ? `${t('serviceDetail.buildLog')} · ${deploymentLog.version}`
            : t('serviceDetail.buildLog')
        }
        closeLabel={t('common.close')}
        size="lg"
        footer={
          <Button variant="ghost" onClick={() => setDeploymentLog(null)}>
            {t('common.close')}
          </Button>
        }
      >
        {deploymentLog?.errorMessage ? (
          <Alert variant="danger" className="mb-3">
            {deploymentLog.errorMessage}
          </Alert>
        ) : null}
        <pre
          dir="ltr"
          className="max-h-96 overflow-auto rounded-lg border border-line bg-surface-muted p-3 font-mono text-[11px] leading-5 text-ink-soft"
        >
          {deploymentLog?.buildLog || t('serviceDetail.noBuildLog')}
        </pre>
      </Dialog>

      <Dialog
        open={fileVolume !== null}
        onClose={() => setFileVolume(null)}
        title={`${t('serviceDetail.filesTitle')}${fileVolume ? ` · ${fileVolume.name}` : ''}`}
        description={`/${filePath}`}
        closeLabel={t('common.close')}
        size="lg"
        footer={
          <Button variant="ghost" onClick={() => setFileVolume(null)}>
            {t('common.close')}
          </Button>
        }
      >
        <div className="space-y-4">
          {fileError ? <Alert variant="danger">{fileError}</Alert> : null}
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="ghost"
              disabled={!filePath || fileLoading}
              onClick={() => {
                if (!fileVolume) return;
                const parent = filePath.split('/').slice(0, -1).join('/');
                void loadVolumeFiles(fileVolume, parent);
              }}
            >
              <ArrowUp />
              {t('serviceDetail.fileUp')}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={fileLoading}
              onClick={() => fileVolume && void loadVolumeFiles(fileVolume, filePath)}
            >
              <RefreshCw />
              {t('common.refresh')}
            </Button>
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-line px-3 py-2 text-xs font-medium text-ink-soft hover:bg-surface-muted">
              <Upload className="size-4" />
              {t('serviceDetail.fileUpload')}
              <input type="file" className="sr-only" onChange={uploadVolumeFile} />
            </label>
          </div>

          {fileLoading ? (
            <p className="py-4 text-sm text-ink-muted">{t('common.loading')}</p>
          ) : fileEntries.length === 0 ? (
            <p className="py-4 text-sm text-ink-muted">{t('serviceDetail.filesEmpty')}</p>
          ) : (
            <div className="max-h-64 divide-y divide-line overflow-auto rounded-lg border border-line">
              {fileEntries.map((entry) => {
                const entryPath = filePath ? `${filePath}/${entry.name}` : entry.name;
                return (
                  <button
                    key={entry.name}
                    type="button"
                    className={`flex w-full items-center gap-3 px-3 py-2 text-start text-sm hover:bg-surface-muted ${
                      selectedFile === entryPath ? 'bg-accent-soft' : ''
                    }`}
                    onClick={() => fileVolume && void openVolumeFile(fileVolume, entry)}
                  >
                    {entry.isDir ? (
                      <Folder className="size-4 shrink-0 text-accent" />
                    ) : (
                      <FileText className="size-4 shrink-0 text-ink-faint" />
                    )}
                    <bdi dir="ltr" className="min-w-0 flex-1 truncate font-mono text-xs">
                      {entry.name}
                    </bdi>
                    <span className="shrink-0 text-[11px] text-ink-muted">
                      {entry.isDir
                        ? t('serviceDetail.fileFolder')
                        : formatBytes(entry.size, locale)}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {selectedFile ? (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <bdi dir="ltr" className="font-mono text-xs text-ink-soft">
                  /{selectedFile}
                </bdi>
                <div className="flex gap-2">
                  {confirmDeleteFile ? (
                    <>
                      <Button size="sm" variant="ghost" onClick={() => setConfirmDeleteFile(false)}>
                        {t('common.cancel')}
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        loading={fileSaving}
                        onClick={() => void deleteVolumeFile()}
                      >
                        {t('serviceDetail.fileConfirmDelete')}
                      </Button>
                    </>
                  ) : (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-danger hover:bg-danger-soft"
                      disabled={fileSaving}
                      onClick={() => setConfirmDeleteFile(true)}
                    >
                      <Trash2 />
                      {t('common.delete')}
                    </Button>
                  )}
                  <Button size="sm" loading={fileSaving} onClick={() => void saveVolumeFile()}>
                    <Save />
                    {t('common.save')}
                  </Button>
                </div>
              </div>
              <textarea
                value={fileContent}
                onChange={(event) => setFileContent(event.target.value)}
                dir="ltr"
                rows={12}
                className="w-full rounded-lg border border-line bg-surface px-3 py-2 font-mono text-xs text-ink outline-none focus:border-accent"
              />
            </div>
          ) : null}
        </div>
      </Dialog>

      <Dialog
        open={resizeVolumeTarget !== null}
        onClose={() => setResizeVolumeTarget(null)}
        title={t('serviceDetail.resizeVolume')}
        description={t('serviceDetail.resizeHint')}
        closeLabel={t('common.close')}
        footer={
          <>
            <Button variant="ghost" onClick={() => setResizeVolumeTarget(null)}>
              {t('common.cancel')}
            </Button>
            <Button
              type="submit"
              form="resize-volume-form"
              loading={resizing}
              disabled={
                !resizeVolumeTarget || Number(resizeSize) <= (resizeVolumeTarget?.sizeMb ?? 0)
              }
            >
              {t('serviceDetail.resizeVolume')}
            </Button>
          </>
        }
      >
        <form
          id="resize-volume-form"
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            void resizeVolume();
          }}
        >
          {volumeError ? <Alert variant="danger">{volumeError}</Alert> : null}
          <FormField label={t('serviceDetail.volumeNewSize')} htmlFor="resize-volume-size" required>
            <Input
              id="resize-volume-size"
              type="number"
              min={resizeVolumeTarget ? resizeVolumeTarget.sizeMb + 1 : 64}
              max={1048576}
              value={resizeSize}
              onChange={(event) => setResizeSize(event.target.value)}
              dir="ltr"
              required
            />
          </FormField>
        </form>
      </Dialog>

      <Card>
        <CardHeader className="flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>{t('serviceDetail.deployments')}</CardTitle>
            <p className="mt-1 text-xs text-ink-muted">{t('serviceDetail.deploymentsDesc')}</p>
          </div>
          {canManage ? (
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-line px-3 py-2 text-xs font-medium text-ink-soft hover:bg-surface-muted">
                <Upload className="size-4" />
                {deployFile ? deployFile.name : t('serviceDetail.chooseSource')}
                <input
                  type="file"
                  accept=".tar.gz,.tgz,application/gzip"
                  className="sr-only"
                  onChange={(event) => setDeployFile(event.target.files?.[0] ?? null)}
                />
              </label>
              <Button
                size="sm"
                loading={deploying}
                disabled={!deployFile}
                onClick={() => void uploadDeployment()}
              >
                {t('serviceDetail.deploy')}
              </Button>
            </div>
          ) : null}
        </CardHeader>
        <CardContent className="space-y-3 pt-4">
          {deployError ? <Alert variant="danger">{deployError}</Alert> : null}
          {deployments.length === 0 ? (
            <EmptyState
              icon={Rocket}
              title={t('serviceDetail.noDeployments')}
              description={t('serviceDetail.deploymentsDesc')}
              className="border-0 bg-transparent px-0 py-4"
            />
          ) : (
            <div className="divide-y divide-line">
              {deployments.map((deployment) => (
                <div
                  key={deployment.id}
                  className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-ink">
                      <bdi dir="ltr" className="font-mono text-xs">
                        {deployment.version}
                      </bdi>
                      <StatusPill
                        status={deployment.status}
                        label={
                          dict[`serviceDetail.deploymentStatus.${deployment.status}`] ??
                          deployment.status
                        }
                      />
                      {service.currentDeploymentId === deployment.id ? (
                        <Badge tone="accent">{t('serviceDetail.currentDeployment')}</Badge>
                      ) : null}
                    </p>
                    <p className="mt-1 text-[11px] text-ink-muted">
                      {formatRelativeTime(deployment.createdAt, locale)}
                      {deployment.artifact?.imageRef ? (
                        <bdi dir="ltr" className="ms-2 font-mono">
                          {deployment.artifact.imageRef}
                        </bdi>
                      ) : null}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    <Button size="sm" variant="ghost" onClick={() => setDeploymentLog(deployment)}>
                      {t('serviceDetail.viewBuildLog')}
                    </Button>
                    {canManage &&
                    deployment.status === 'SUCCEEDED' &&
                    service.currentDeploymentId !== deployment.id ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        loading={rollingBack === deployment.id}
                        onClick={() => void rollbackDeployment(deployment)}
                      >
                        {t('serviceDetail.rollback')}
                      </Button>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={domainOpen}
        onClose={() => setDomainOpen(false)}
        title={t('serviceDetail.addDomain')}
        description={t('serviceDetail.domainsDesc')}
        closeLabel={t('common.close')}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDomainOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" form="create-domain-form" loading={savingDomain}>
              {t('common.create')}
            </Button>
          </>
        }
      >
        <form id="create-domain-form" onSubmit={createDomain} className="space-y-4">
          {domainError ? <Alert variant="danger">{domainError}</Alert> : null}
          <FormField label={t('serviceDetail.domainName')} htmlFor="domain-fqdn" required>
            <Input
              id="domain-fqdn"
              value={domainName}
              onChange={(event) => setDomainName(event.target.value.toLowerCase())}
              placeholder="app.example.com"
              dir="ltr"
              className="font-mono text-xs"
              required
            />
          </FormField>
          <p className="text-[11px] leading-6 text-ink-muted">
            {t('serviceDetail.domainRoutingPending')}
          </p>
        </form>
      </Dialog>

      <Dialog
        open={deleteDomainTarget !== null}
        onClose={() => setDeleteDomainTarget(null)}
        title={t('serviceDetail.deleteDomain')}
        description={
          deleteDomainTarget
            ? t('serviceDetail.deleteDomainConfirm', { name: deleteDomainTarget.fqdn })
            : undefined
        }
        closeLabel={t('common.close')}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleteDomainTarget(null)}>
              {t('common.cancel')}
            </Button>
            <Button
              variant="danger"
              loading={domainActionId === deleteDomainTarget?.id}
              onClick={() => void deleteDomain()}
            >
              {t('common.delete')}
            </Button>
          </>
        }
      >
        {domainError ? <Alert variant="danger">{domainError}</Alert> : null}
      </Dialog>

      <Dialog
        open={deleteVolumeTarget !== null}
        onClose={() => setDeleteVolumeTarget(null)}
        title={t('serviceDetail.deleteVolume')}
        description={
          deleteVolumeTarget
            ? t('serviceDetail.deleteVolumeConfirm', { name: deleteVolumeTarget.name })
            : undefined
        }
        closeLabel={t('common.close')}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleteVolumeTarget(null)}>
              {t('common.cancel')}
            </Button>
            <Button
              variant="danger"
              loading={volumeActionId === deleteVolumeTarget?.id}
              onClick={() => void deleteVolume()}
            >
              {t('common.delete')}
            </Button>
          </>
        }
      >
        {volumeError ? <Alert variant="danger">{volumeError}</Alert> : null}
      </Dialog>
    </div>
  );
}
