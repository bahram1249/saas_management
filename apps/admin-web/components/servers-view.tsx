'use client';

import {
  Activity,
  HardDrive,
  KeyRound,
  Plus,
  Power,
  RefreshCw,
  ServerCog,
  ShieldOff,
  Trash2,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import type {
  EnrollmentTokenResponse,
  InfrastructureServer,
  OperationSummary,
  ServerRole,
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
  StatusPill,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeadCell,
  TableRow,
  toast,
} from '@abarhost/ui';
import { formatDate, formatNumber, formatRelativeTime } from '@abarhost/localization';
import { useI18n } from '@abarhost/localization/react';
import { browserApi } from '@/lib/client-api';
import { errorText } from '@/lib/errors';

const ALL_ROLES: ServerRole[] = ['APPLICATION', 'DATABASE', 'BUILD', 'BACKUP', 'DEDICATED'];

export function ServersView({
  servers,
  operations,
}: {
  servers: InfrastructureServer[];
  operations: OperationSummary[];
}) {
  const { t, locale, dictionary } = useI18n();
  const router = useRouter();
  const dict = dictionary as unknown as Record<string, string>;

  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState('');
  const [hostname, setHostname] = useState('');
  const [cpuCores, setCpuCores] = useState('8');
  const [memoryMb, setMemoryMb] = useState('8192');
  const [diskMb, setDiskMb] = useState('100000');
  const [roles, setRoles] = useState<ServerRole[]>(['APPLICATION']);
  const [labels, setLabels] = useState('');
  const [createError, setCreateError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const [enrollment, setEnrollment] = useState<EnrollmentTokenResponse | null>(null);
  const [enrollError, setEnrollError] = useState<string | null>(null);
  const [enrolling, setEnrolling] = useState(false);
  const [enrollTargetName, setEnrollTargetName] = useState('');

  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<InfrastructureServer | null>(null);
  const [removeTarget, setRemoveTarget] = useState<InfrastructureServer | null>(null);
  const [confirming, setConfirming] = useState(false);

  function toggleRole(role: ServerRole) {
    setRoles((current) =>
      current.includes(role) ? current.filter((item) => item !== role) : [...current, role],
    );
  }

  async function createServer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCreateError(null);
    setCreating(true);
    try {
      const server = await browserApi.post<InfrastructureServer>('/admin/servers', {
        name: name.trim(),
        hostname: hostname.trim().toLowerCase(),
        cpuCores: Number(cpuCores),
        memoryMb: Number(memoryMb),
        diskMb: Number(diskMb),
        roles: roles.length ? roles : ['APPLICATION'],
        labels: labels
          .split(',')
          .map((label) => label.trim())
          .filter(Boolean),
      });
      toast.success(t('servers.serverCreated'));
      setCreateOpen(false);
      setName('');
      setHostname('');
      setLabels('');
      setRoles(['APPLICATION']);
      router.refresh();
      await openEnrollment(server);
    } catch (error) {
      setCreateError(errorText(locale, error));
    } finally {
      setCreating(false);
    }
  }

  async function openEnrollment(server: InfrastructureServer) {
    setEnrollTargetName(server.name);
    setEnrollment(null);
    setEnrollError(null);
    setEnrolling(true);
    try {
      const response = await browserApi.post<EnrollmentTokenResponse>(
        `/admin/servers/${server.id}/enrollment-tokens`,
        { ttlMinutes: 60 },
      );
      setEnrollment(response);
    } catch (error) {
      setEnrollError(errorText(locale, error));
    } finally {
      setEnrolling(false);
    }
  }

  async function toggleMaintenance(server: InfrastructureServer) {
    setBusyId(server.id);
    setActionError(null);
    try {
      await browserApi.patch(`/admin/servers/${server.id}`, {
        maintenanceMode: !server.maintenanceMode,
      });
      toast.success(t('servers.updated'));
      router.refresh();
    } catch (error) {
      setActionError(errorText(locale, error));
    } finally {
      setBusyId(null);
    }
  }

  async function probe(server: InfrastructureServer) {
    setBusyId(server.id);
    setActionError(null);
    try {
      await browserApi.post(`/admin/servers/${server.id}/probe`, {});
      toast.success(t('servers.probeQueued'));
      window.setTimeout(() => router.refresh(), 1800);
    } catch (error) {
      setActionError(errorText(locale, error));
    } finally {
      setBusyId(null);
    }
  }

  async function revokeAgent() {
    if (!revokeTarget) return;
    setConfirming(true);
    setActionError(null);
    try {
      await browserApi.post(`/admin/servers/${revokeTarget.id}/revoke-agent`);
      toast.success(t('servers.agentRevoked'));
      setRevokeTarget(null);
      router.refresh();
    } catch (error) {
      setActionError(errorText(locale, error));
    } finally {
      setConfirming(false);
    }
  }

  async function removeServer() {
    if (!removeTarget) return;
    setConfirming(true);
    setActionError(null);
    try {
      await browserApi.delete(`/admin/servers/${removeTarget.id}`);
      toast.success(t('servers.removed'));
      setRemoveTarget(null);
      router.refresh();
    } catch (error) {
      setActionError(errorText(locale, error));
    } finally {
      setConfirming(false);
    }
  }

  function serverStatus(server: InfrastructureServer): string {
    return server.status === 'OFFLINE' && server.maintenanceMode ? 'MAINTENANCE' : server.status;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('servers.title')}
        description={t('servers.subtitle')}
        actions={
          <Button onClick={() => setCreateOpen(true)}>
            <Plus />
            {t('servers.new')}
          </Button>
        }
      />

      {actionError ? <Alert variant="danger">{actionError}</Alert> : null}

      {servers.length === 0 ? (
        <EmptyState
          icon={ServerCog}
          title={t('servers.empty')}
          description={t('servers.emptyDesc')}
          action={
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              <Plus />
              {t('servers.new')}
            </Button>
          }
        />
      ) : (
        <Card>
          <CardContent className="p-0">
            <Table>
              <TableHead>
                <TableRow>
                  <TableHeadCell>{t('servers.name')}</TableHeadCell>
                  <TableHeadCell>{t('common.status')}</TableHeadCell>
                  <TableHeadCell>{t('servers.capacity')}</TableHeadCell>
                  <TableHeadCell>{t('servers.agent')}</TableHeadCell>
                  <TableHeadCell>{t('common.actions')}</TableHeadCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {servers.map((server) => {
                  const online = server.status === 'ONLINE';
                  const hasAgent = Boolean(server.agent && !server.agent.revokedAt);
                  return (
                    <TableRow key={server.id}>
                      <TableCell>
                        <div className="min-w-0">
                          <p className="flex flex-wrap items-center gap-1.5 font-medium text-ink">
                            {server.name}
                            {server.maintenanceMode ? (
                              <Badge tone="warning">{t('servers.maintenance')}</Badge>
                            ) : null}
                          </p>
                          <bdi
                            dir="ltr"
                            className="mt-0.5 block font-mono text-[11px] text-ink-faint"
                          >
                            {server.hostname}
                          </bdi>
                          <div className="mt-1 flex flex-wrap gap-1">
                            {server.roles.map((role) => (
                              <Badge key={role} tone="outline">
                                {dict[`servers.role.${role.toLowerCase()}`] ?? role}
                              </Badge>
                            ))}
                            {server.labels.map((label) => (
                              <Badge key={label} tone="neutral">
                                {label}
                              </Badge>
                            ))}
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="space-y-1">
                          <StatusPill
                            status={serverStatus(server)}
                            label={
                              dict[`servers.status.${serverStatus(server)}`] ?? serverStatus(server)
                            }
                          />
                          <p className="text-[11px] text-ink-faint">
                            {dict[`servers.servicesVolumes`]
                              ?.replace('{services}', String(server.serviceCount))
                              .replace('{volumes}', String(server.volumeCount))}
                          </p>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="space-y-0.5 text-xs text-ink-soft">
                          <p className="flex items-center gap-1">
                            <HardDrive className="size-3 text-ink-faint" />
                            {formatNumber(server.cpuMillicores / 1000, locale)} vCPU
                          </p>
                          <p>
                            {formatNumber(server.memoryMb / 1024, locale, {
                              maximumFractionDigits: 1,
                            })}{' '}
                            GB RAM
                          </p>
                          <p>
                            {formatNumber(server.diskMb / 1024, locale, {
                              maximumFractionDigits: 0,
                            })}{' '}
                            GB disk
                          </p>
                        </div>
                      </TableCell>
                      <TableCell>
                        {hasAgent ? (
                          <div className="space-y-0.5 text-xs">
                            <p className="flex items-center gap-1 text-success-ink">
                              <Activity className="size-3" />
                              {server.agentVersion ?? server.agent?.version ?? '—'}
                            </p>
                            <p className="text-ink-muted" suppressHydrationWarning>
                              {t('servers.lastHeartbeat')}:{' '}
                              {server.lastHeartbeatAt
                                ? formatRelativeTime(server.lastHeartbeatAt, locale)
                                : t('servers.never')}
                            </p>
                            <p className="font-mono text-[10px] text-ink-faint" dir="ltr">
                              {server.arch}
                              {server.os ? ` · ${server.os}` : ''}
                            </p>
                          </div>
                        ) : (
                          <Badge tone="neutral">{t('servers.notEnrolled')}</Badge>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap items-center gap-1">
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => void openEnrollment(server)}
                          >
                            <KeyRound />
                            {t('servers.enroll')}
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={!online || !hasAgent || busyId === server.id}
                            onClick={() => void probe(server)}
                          >
                            <RefreshCw />
                            {t('servers.probe')}
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            title={
                              server.maintenanceMode
                                ? t('servers.maintenanceOff')
                                : t('servers.maintenanceOn')
                            }
                            aria-label={
                              server.maintenanceMode
                                ? t('servers.maintenanceOff')
                                : t('servers.maintenanceOn')
                            }
                            disabled={busyId === server.id}
                            onClick={() => void toggleMaintenance(server)}
                          >
                            <Power
                              className={server.maintenanceMode ? 'text-warning' : undefined}
                            />
                          </Button>
                          {hasAgent ? (
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label={t('servers.revokeAgent')}
                              title={t('servers.revokeAgent')}
                              onClick={() => setRevokeTarget(server)}
                            >
                              <ShieldOff className="text-danger" />
                            </Button>
                          ) : null}
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={t('servers.remove')}
                            title={t('servers.remove')}
                            onClick={() => setRemoveTarget(server)}
                          >
                            <Trash2 className="text-danger" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <CardTitle>{t('servers.operations')}</CardTitle>
          <Button
            variant="ghost"
            size="icon"
            aria-label={t('common.retry')}
            onClick={() => router.refresh()}
          >
            <RefreshCw />
          </Button>
        </CardHeader>
        <CardContent className="p-0 pt-3">
          {operations.length === 0 ? (
            <p className="px-5 pb-5 text-sm text-ink-muted">{t('servers.noOperations')}</p>
          ) : (
            <Table>
              <TableHead>
                <TableRow>
                  <TableHeadCell>{t('common.actions')}</TableHeadCell>
                  <TableHeadCell>{t('common.status')}</TableHeadCell>
                  <TableHeadCell>{t('servers.name')}</TableHeadCell>
                  <TableHeadCell>{t('common.created')}</TableHeadCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {operations.map((operation) => (
                  <TableRow key={operation.id}>
                    <TableCell>
                      <p className="font-medium text-ink">
                        {dict[`servers.operationType.${operation.type}`] ?? operation.type}
                      </p>
                      <bdi dir="ltr" className="font-mono text-[10px] text-ink-faint">
                        {operation.id}
                      </bdi>
                      {operation.errorMessage ? (
                        <p className="mt-1 max-w-md text-[11px] text-danger">
                          {operation.errorMessage}
                        </p>
                      ) : null}
                    </TableCell>
                    <TableCell>
                      <StatusPill
                        status={operation.status}
                        label={
                          dict[`servers.operationStatus.${operation.status}`] ?? operation.status
                        }
                      />
                      <p className="mt-1 text-[11px] text-ink-faint">
                        {t('servers.attempts', { count: operation.attempts })}
                      </p>
                    </TableCell>
                    <TableCell className="text-xs">{operation.server?.name ?? '—'}</TableCell>
                    <TableCell className="text-xs text-ink-muted">
                      {formatDate(operation.createdAt, locale, {
                        dateStyle: 'short',
                        timeStyle: 'short',
                      })}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title={t('servers.createTitle')}
        description={t('servers.createDesc')}
        closeLabel={t('common.close')}
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setCreateOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" form="create-server-form" loading={creating}>
              {t('servers.create')}
            </Button>
          </>
        }
      >
        <form id="create-server-form" onSubmit={createServer} className="space-y-4">
          {createError ? <Alert variant="danger">{createError}</Alert> : null}
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label={t('servers.name')} htmlFor="server-name" required>
              <Input
                id="server-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder={t('servers.namePlaceholder')}
                autoFocus
                required
              />
            </FormField>
            <FormField
              label={t('servers.hostname')}
              htmlFor="server-hostname"
              hint={t('servers.hostnameHint')}
              required
            >
              <Input
                id="server-hostname"
                value={hostname}
                onChange={(event) => setHostname(event.target.value)}
                dir="ltr"
                className="font-mono text-xs"
                placeholder="server-1.example.com"
                required
              />
            </FormField>
            <FormField label={t('servers.cpuCores')} htmlFor="server-cpu" required>
              <Input
                id="server-cpu"
                type="number"
                min={1}
                max={256}
                value={cpuCores}
                onChange={(event) => setCpuCores(event.target.value)}
                dir="ltr"
                required
              />
            </FormField>
            <FormField label={t('servers.memoryMb')} htmlFor="server-memory" required>
              <Input
                id="server-memory"
                type="number"
                min={512}
                value={memoryMb}
                onChange={(event) => setMemoryMb(event.target.value)}
                dir="ltr"
                required
              />
            </FormField>
            <FormField label={t('servers.diskMb')} htmlFor="server-disk" required>
              <Input
                id="server-disk"
                type="number"
                min={1024}
                value={diskMb}
                onChange={(event) => setDiskMb(event.target.value)}
                dir="ltr"
                required
              />
            </FormField>
            <FormField
              label={t('servers.labels')}
              htmlFor="server-labels"
              hint={t('servers.labelsHint')}
            >
              <Input
                id="server-labels"
                value={labels}
                onChange={(event) => setLabels(event.target.value)}
                dir="ltr"
                placeholder="production, tehran"
              />
            </FormField>
          </div>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-ink">{t('servers.roles')}</legend>
            <div className="flex flex-wrap gap-2">
              {ALL_ROLES.map((role) => (
                <label
                  key={role}
                  className="flex cursor-pointer items-center gap-2 rounded-md border border-line px-3 py-1.5 text-xs text-ink-soft hover:bg-surface-2"
                >
                  <input
                    type="checkbox"
                    checked={roles.includes(role)}
                    onChange={() => toggleRole(role)}
                    className="size-3.5 accent-[hsl(var(--accent))]"
                  />
                  {dict[`servers.role.${role.toLowerCase()}`] ?? role}
                </label>
              ))}
            </div>
          </fieldset>
        </form>
      </Dialog>

      <Dialog
        open={enrolling || enrollment !== null || enrollError !== null}
        onClose={() => {
          setEnrollment(null);
          setEnrollError(null);
        }}
        title={t('servers.enrollmentTitle')}
        description={`${enrollTargetName} — ${t('servers.enrollmentDesc')}`}
        closeLabel={t('common.close')}
        size="lg"
        footer={
          <Button
            onClick={() => {
              setEnrollment(null);
              setEnrollError(null);
            }}
          >
            {t('common.close')}
          </Button>
        }
      >
        {enrolling ? <p className="text-sm text-ink-muted">{t('common.loading')}</p> : null}
        {enrollError ? <Alert variant="danger">{enrollError}</Alert> : null}
        {enrollment ? (
          <div className="space-y-4">
            <CodeValue
              value={enrollment.installCommand}
              label={t('servers.installCommand')}
              copyLabel={t('common.copy')}
              copiedLabel={t('common.copied')}
            />
            <CodeValue
              value={enrollment.token}
              label={t('servers.tokenLabel')}
              copyLabel={t('common.copy')}
              copiedLabel={t('common.copied')}
            />
            <p className="text-xs text-ink-muted">
              {t('servers.expires', {
                when: formatDate(enrollment.expiresAt, locale, {
                  dateStyle: 'short',
                  timeStyle: 'short',
                }),
              })}
            </p>
            <Alert variant="info">{t('servers.enrollNote')}</Alert>
          </div>
        ) : null}
      </Dialog>

      <Dialog
        open={revokeTarget !== null}
        onClose={() => setRevokeTarget(null)}
        title={t('servers.revokeAgent')}
        description={
          revokeTarget ? t('servers.revokeConfirm', { name: revokeTarget.name }) : undefined
        }
        closeLabel={t('common.close')}
        footer={
          <>
            <Button variant="ghost" onClick={() => setRevokeTarget(null)}>
              {t('common.cancel')}
            </Button>
            <Button variant="danger" loading={confirming} onClick={() => void revokeAgent()}>
              {t('servers.revokeAgent')}
            </Button>
          </>
        }
      >
        {actionError ? <Alert variant="danger">{actionError}</Alert> : null}
      </Dialog>

      <Dialog
        open={removeTarget !== null}
        onClose={() => setRemoveTarget(null)}
        title={t('servers.remove')}
        description={
          removeTarget ? t('servers.removeConfirm', { name: removeTarget.name }) : undefined
        }
        closeLabel={t('common.close')}
        footer={
          <>
            <Button variant="ghost" onClick={() => setRemoveTarget(null)}>
              {t('common.cancel')}
            </Button>
            <Button variant="danger" loading={confirming} onClick={() => void removeServer()}>
              {t('common.delete')}
            </Button>
          </>
        }
      >
        {actionError ? <Alert variant="danger">{actionError}</Alert> : null}
      </Dialog>
    </div>
  );
}
