'use client';

import { KeyRound, Plus, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import type { ApiToken, WorkspaceRole } from '@abarhost/contracts';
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
} from '@abarhost/ui';
import { formatDate, formatRelativeTime } from '@abarhost/localization';
import { useI18n } from '@abarhost/localization/react';
import { browserApi } from '@/lib/client-api';
import { errorText } from '@/lib/errors';

const roleRank: Record<WorkspaceRole, number> = { VIEWER: 1, DEVELOPER: 2, ADMIN: 3, OWNER: 4 };

function tokenStatus(token: ApiToken): 'REVOKED' | 'EXPIRED' | 'ACTIVE' {
  if (token.revokedAt) return 'REVOKED';
  if (new Date(token.expiresAt).getTime() < Date.now()) return 'EXPIRED';
  return 'ACTIVE';
}

export function TokensView({
  tokens,
  role,
  workspaceId,
  initialOpen,
}: {
  tokens: ApiToken[];
  role: WorkspaceRole;
  workspaceId: string;
  initialOpen: boolean;
}) {
  const { t, locale, dictionary } = useI18n();
  const router = useRouter();
  const dict = dictionary as unknown as Record<string, string>;
  const allowed = roleRank[role] >= roleRank.ADMIN;

  const [open, setOpen] = useState(initialOpen && allowed);
  const [name, setName] = useState('');
  const [expiresInDays, setExpiresInDays] = useState(90);
  const [scopes, setScopes] = useState<string[]>(['read', 'write']);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdToken, setCreatedToken] = useState<string | null>(null);

  const [revokeTarget, setRevokeTarget] = useState<ApiToken | null>(null);
  const [revoking, setRevoking] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  function toggleScope(scope: string) {
    setScopes((current) => {
      const next = current.includes(scope)
        ? current.filter((item) => item !== scope)
        : [...current, scope];
      return next.length ? next : ['read'];
    });
  }

  async function createToken(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setPending(true);
    try {
      const created = await browserApi.post<ApiToken>(`/workspaces/${workspaceId}/tokens`, {
        name: name.trim(),
        expiresInDays: Number(expiresInDays),
        scopes,
      });
      setCreatedToken(created.token ?? null);
      setName('');
      router.refresh();
    } catch (err) {
      setError(errorText(locale, err));
    } finally {
      setPending(false);
    }
  }

  async function revokeToken() {
    if (!revokeTarget) return;
    setRevoking(true);
    setActionError(null);
    try {
      await browserApi.delete(`/workspaces/${workspaceId}/tokens/${revokeTarget.id}`);
      setRevokeTarget(null);
      router.refresh();
    } catch (err) {
      setActionError(errorText(locale, err));
    } finally {
      setRevoking(false);
    }
  }

  if (!allowed) {
    return (
      <div className="space-y-6">
        <PageHeader title={t('tokens.title')} description={t('tokens.subtitle')} />
        <Alert variant="warning" title={t('common.permissionDenied')}>
          {t('tokens.adminOnly')}
        </Alert>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('tokens.title')}
        description={t('tokens.subtitle')}
        actions={
          <Button onClick={() => setOpen(true)}>
            <Plus />
            {t('tokens.new')}
          </Button>
        }
      />

      {actionError ? <Alert variant="danger">{actionError}</Alert> : null}

      <Card>
        <CardHeader>
          <CardTitle>{t('tokens.title')}</CardTitle>
        </CardHeader>
        <CardContent className="pt-4">
          {tokens.length === 0 ? (
            <EmptyState
              icon={KeyRound}
              title={t('tokens.empty')}
              description={t('tokens.emptyDesc')}
              action={
                <Button size="sm" onClick={() => setOpen(true)}>
                  <Plus />
                  {t('tokens.new')}
                </Button>
              }
              className="border-0 bg-transparent px-0 py-6"
            />
          ) : (
            <div className="divide-y divide-line">
              {tokens.map((token) => {
                const status = tokenStatus(token);
                return (
                  <div
                    key={token.id}
                    className="flex flex-col gap-3 py-3.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center"
                  >
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-surface-2 text-ink-muted">
                      <KeyRound className="size-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-medium text-ink">{token.name}</p>
                        <StatusPill
                          status={status}
                          label={dict[`tokens.status.${status.toLowerCase()}`] ?? status}
                        />
                      </div>
                      <p className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-ink-muted">
                        <bdi dir="ltr" className="font-mono">
                          abh_{token.prefix}_…
                        </bdi>
                        <span aria-hidden>·</span>
                        <span>
                          {t('common.expiresAt')}: {formatDate(token.expiresAt, locale)}
                        </span>
                        <span aria-hidden>·</span>
                        <span suppressHydrationWarning>
                          {token.lastUsedAt
                            ? formatRelativeTime(token.lastUsedAt, locale)
                            : t('tokens.lastUsedNever')}
                        </span>
                      </p>
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {token.scopes.map((scope) => (
                          <Badge key={scope} tone="outline">
                            {dict[`tokens.scope.${scope}`] ?? scope}
                          </Badge>
                        ))}
                      </div>
                    </div>
                    {status === 'ACTIVE' ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-danger hover:bg-danger-soft"
                        onClick={() => {
                          setActionError(null);
                          setRevokeTarget(token);
                        }}
                      >
                        <Trash2 />
                        {t('tokens.revoke')}
                      </Button>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={open && !createdToken}
        onClose={() => {
          setOpen(false);
          setError(null);
        }}
        title={t('tokens.createTitle')}
        description={t('tokens.createDesc')}
        closeLabel={t('common.close')}
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" form="create-token-form" loading={pending}>
              {t('tokens.createSubmit')}
            </Button>
          </>
        }
      >
        <form id="create-token-form" onSubmit={createToken} className="space-y-4">
          {error ? <Alert variant="danger">{error}</Alert> : null}
          <FormField label={t('tokens.name')} htmlFor="token-name" required>
            <Input
              id="token-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder={t('tokens.namePlaceholder')}
              autoFocus
              required
            />
          </FormField>
          <FormField label={t('tokens.expiresIn')} htmlFor="token-expiry" required>
            <Select
              id="token-expiry"
              value={expiresInDays}
              onChange={(event) => setExpiresInDays(Number(event.target.value))}
            >
              <option value={30}>30</option>
              <option value={90}>90</option>
              <option value={180}>180</option>
              <option value={365}>365</option>
            </Select>
          </FormField>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-ink">{t('tokens.scopes')}</legend>
            {[
              { value: 'read', label: t('tokens.scope.read') },
              { value: 'write', label: t('tokens.scope.write') },
            ].map((scope) => (
              <label
                key={scope.value}
                className="flex cursor-pointer items-center gap-2 rounded-md border border-line px-3 py-2 text-sm text-ink-soft transition-colors hover:bg-surface-2"
              >
                <input
                  type="checkbox"
                  checked={scopes.includes(scope.value)}
                  onChange={() => toggleScope(scope.value)}
                  className="size-4 accent-[hsl(var(--accent))]"
                />
                {scope.label}
              </label>
            ))}
          </fieldset>
        </form>
      </Dialog>

      <Dialog
        open={createdToken !== null}
        onClose={() => {
          setCreatedToken(null);
          setOpen(false);
        }}
        title={t('tokens.secretTitle')}
        description={t('tokens.secretWarning')}
        closeLabel={t('common.close')}
        footer={
          <Button
            onClick={() => {
              setCreatedToken(null);
              setOpen(false);
            }}
          >
            {t('common.close')}
          </Button>
        }
      >
        <div className="space-y-3">
          <Alert variant="warning">{t('tokens.secretWarning')}</Alert>
          {createdToken ? (
            <CodeValue
              value={createdToken}
              label={t('tokens.secretTitle')}
              copyLabel={t('common.copy')}
              copiedLabel={t('common.copied')}
            />
          ) : null}
        </div>
      </Dialog>

      <Dialog
        open={revokeTarget !== null}
        onClose={() => setRevokeTarget(null)}
        title={t('tokens.revoke')}
        description={
          revokeTarget ? t('tokens.revokeConfirm', { name: revokeTarget.name }) : undefined
        }
        closeLabel={t('common.close')}
        footer={
          <>
            <Button variant="ghost" onClick={() => setRevokeTarget(null)}>
              {t('common.cancel')}
            </Button>
            <Button variant="danger" loading={revoking} onClick={() => void revokeToken()}>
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
