'use client';

import { Mail, Trash2, UserPlus } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import type { Invitation, Member, WorkspaceRole } from '@abarhost/contracts';
import {
  Alert,
  Avatar,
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
} from '@abarhost/ui';
import { formatDate, formatRelativeTime } from '@abarhost/localization';
import { useI18n } from '@abarhost/localization/react';
import { browserApi } from '@/lib/client-api';
import { errorText, fieldError } from '@/lib/errors';

const roleRank: Record<WorkspaceRole, number> = {
  VIEWER: 1,
  DEVELOPER: 2,
  ADMIN: 3,
  OWNER: 4,
};

function roleKey(role: WorkspaceRole): string {
  return `common.${role.toLowerCase()}`;
}

export function TeamView({
  members,
  invitations,
  role,
  meUserId,
  workspaceId,
  initialInviteOpen,
}: {
  members: Member[];
  invitations: Invitation[];
  role: WorkspaceRole;
  meUserId: string;
  workspaceId: string;
  initialInviteOpen: boolean;
}) {
  const { t, locale, dictionary } = useI18n();
  const router = useRouter();
  const dict = dictionary as unknown as Record<string, string>;
  const canManage = roleRank[role] >= roleRank.ADMIN;
  const canGrantOwner = role === 'OWNER';

  const [inviteOpen, setInviteOpen] = useState(initialInviteOpen);
  const [email, setEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<WorkspaceRole>('DEVELOPER');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [inviteLink, setInviteLink] = useState<string | null>(null);

  const [removeTarget, setRemoveTarget] = useState<Member | null>(null);
  const [removing, setRemoving] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [revokeTarget, setRevokeTarget] = useState<Invitation | null>(null);
  const [revoking, setRevoking] = useState(false);

  async function sendInvite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setEmailError(null);
    setPending(true);
    try {
      const created = await browserApi.post<Invitation>(`/workspaces/${workspaceId}/invitations`, {
        email: email.trim(),
        role: inviteRole,
      });
      if (created.acceptToken) {
        setInviteLink(`${window.location.origin}/invitations/${created.acceptToken}`);
      }
      setEmail('');
      setInviteRole('DEVELOPER');
      router.refresh();
    } catch (err) {
      setError(errorText(locale, err));
      setEmailError(fieldError(err, 'email', locale));
    } finally {
      setPending(false);
    }
  }

  async function changeRole(member: Member, nextRole: WorkspaceRole) {
    setBusyId(member.id);
    setActionError(null);
    try {
      await browserApi.patch(`/workspaces/${workspaceId}/members/${member.user.id}`, {
        role: nextRole,
      });
      router.refresh();
    } catch (err) {
      setActionError(errorText(locale, err));
    } finally {
      setBusyId(null);
    }
  }

  async function removeMember() {
    if (!removeTarget) return;
    setRemoving(true);
    setActionError(null);
    try {
      await browserApi.delete(`/workspaces/${workspaceId}/members/${removeTarget.user.id}`);
      setRemoveTarget(null);
      router.refresh();
    } catch (err) {
      setActionError(errorText(locale, err));
    } finally {
      setRemoving(false);
    }
  }

  async function revokeInvitation() {
    if (!revokeTarget) return;
    setRevoking(true);
    setActionError(null);
    try {
      await browserApi.delete(`/workspaces/${workspaceId}/invitations/${revokeTarget.id}`);
      setRevokeTarget(null);
      router.refresh();
    } catch (err) {
      setActionError(errorText(locale, err));
    } finally {
      setRevoking(false);
    }
  }

  const assignableRoles: WorkspaceRole[] = canGrantOwner
    ? ['OWNER', 'ADMIN', 'DEVELOPER', 'VIEWER']
    : ['ADMIN', 'DEVELOPER', 'VIEWER'];

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('team.title')}
        description={t('team.subtitle')}
        actions={
          canManage ? (
            <Button
              onClick={() => {
                setInviteOpen(true);
                setInviteLink(null);
                setError(null);
              }}
            >
              <UserPlus />
              {t('team.invite')}
            </Button>
          ) : undefined
        }
      />

      {actionError ? <Alert variant="danger">{actionError}</Alert> : null}
      {!canManage ? <Alert variant="info">{t('team.adminOnly')}</Alert> : null}

      <Card>
        <CardHeader>
          <CardTitle>{t('team.members')}</CardTitle>
        </CardHeader>
        <CardContent className="pt-4">
          <div className="divide-y divide-line">
            {members.map((member) => {
              const isSelf = member.user.id === meUserId;
              const targetIsOwner = member.role === 'OWNER';
              const canActOn =
                canManage &&
                !isSelf &&
                (targetIsOwner ? canGrantOwner : roleRank[role] > roleRank[member.role]);
              return (
                <div
                  key={member.id}
                  className="flex flex-col gap-3 py-3.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center"
                >
                  <Avatar name={member.user.name} />
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-1.5 text-sm font-medium text-ink">
                      {member.user.name}
                      {isSelf ? <Badge tone="outline">{t('common.you')}</Badge> : null}
                    </p>
                    <p
                      className="truncate text-xs text-ink-muted"
                      dir="ltr"
                      style={{ textAlign: 'start' }}
                    >
                      {member.user.email}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {canManage && !isSelf ? (
                      <Select
                        aria-label={t('team.roleChange')}
                        value={member.role}
                        disabled={busyId === member.id || !canActOn}
                        onChange={(event) =>
                          void changeRole(member, event.target.value as WorkspaceRole)
                        }
                        className="h-8 w-auto min-w-28 text-xs"
                      >
                        {assignableRoles.map((option) => (
                          <option key={option} value={option}>
                            {dict[roleKey(option)] ?? option}
                          </option>
                        ))}
                      </Select>
                    ) : (
                      <Badge tone={member.role === 'OWNER' ? 'accent' : 'neutral'}>
                        {dict[roleKey(member.role)] ?? member.role}
                      </Badge>
                    )}
                    {canActOn ? (
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={t('team.remove')}
                        title={t('team.remove')}
                        onClick={() => {
                          setActionError(null);
                          setRemoveTarget(member);
                        }}
                      >
                        <Trash2 className="text-danger" />
                      </Button>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
          <p className="mt-4 border-t border-line pt-3 text-[11px] text-ink-muted">
            {dict[roleKey(role)] ? t('settings.roleInfo', { role: dict[roleKey(role)] }) : null}
          </p>
        </CardContent>
      </Card>

      <Card className={canManage ? undefined : 'hidden'}>
        <CardHeader>
          <CardTitle>{t('team.pendingInvitations')}</CardTitle>
        </CardHeader>
        <CardContent className="pt-4">
          {invitations.length === 0 ? (
            <EmptyState
              icon={Mail}
              title={t('team.emptyInvitations')}
              className="border-0 bg-transparent px-0 py-4"
            />
          ) : (
            <div className="divide-y divide-line">
              {invitations.map((invitation) => (
                <div
                  key={invitation.id}
                  className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0 flex-1">
                    <p
                      className="truncate text-sm text-ink"
                      dir="ltr"
                      style={{ textAlign: 'start' }}
                    >
                      {invitation.email}
                    </p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-ink-muted">
                      <Badge tone="neutral">
                        {dict[roleKey(invitation.role)] ?? invitation.role}
                      </Badge>
                      {invitation.invitedBy ? (
                        <span>{t('team.invitedBy', { name: invitation.invitedBy.name })}</span>
                      ) : null}
                      <span>
                        {t('team.expires', { when: formatDate(invitation.expiresAt, locale) })}
                      </span>
                    </p>
                  </div>
                  {canManage ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setRevokeTarget(invitation)}
                      className="text-danger hover:bg-danger-soft"
                    >
                      {t('team.revoke')}
                    </Button>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={inviteOpen}
        onClose={() => {
          setInviteOpen(false);
          setInviteLink(null);
          setError(null);
        }}
        title={t('team.inviteTitle')}
        description={t('team.inviteDesc')}
        closeLabel={t('common.close')}
        footer={
          <>
            <Button
              variant="ghost"
              onClick={() => {
                setInviteOpen(false);
                setInviteLink(null);
              }}
            >
              {t('common.close')}
            </Button>
            {!inviteLink ? (
              <Button type="submit" form="invite-form" loading={pending}>
                {t('team.inviteSubmit')}
              </Button>
            ) : null}
          </>
        }
      >
        {inviteLink ? (
          <div className="space-y-3">
            <Alert variant="success" title={t('team.inviteCreated')}>
              {t('team.inviteLinkWarning')}
            </Alert>
            <CodeValue
              label={t('team.inviteLink')}
              value={inviteLink}
              copyLabel={t('common.copy')}
              copiedLabel={t('common.copied')}
            />
          </div>
        ) : (
          <form id="invite-form" onSubmit={sendInvite} className="space-y-4">
            {error ? <Alert variant="danger">{error}</Alert> : null}
            <FormField
              label={t('team.inviteEmail')}
              htmlFor="invite-email"
              error={emailError}
              required
            >
              <Input
                id="invite-email"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                dir="ltr"
                autoFocus
                required
              />
            </FormField>
            <FormField label={t('team.inviteRole')} htmlFor="invite-role" required>
              <Select
                id="invite-role"
                value={inviteRole}
                onChange={(event) => setInviteRole(event.target.value as WorkspaceRole)}
              >
                {assignableRoles
                  .filter((option) => option !== 'OWNER')
                  .map((option) => (
                    <option key={option} value={option}>
                      {dict[roleKey(option)] ?? option}
                    </option>
                  ))}
              </Select>
            </FormField>
            <p className="text-[11px] leading-5 text-ink-muted">
              {dict[`team.roleHint.${inviteRole.toLowerCase()}`] ?? ''}
            </p>
          </form>
        )}
      </Dialog>

      <Dialog
        open={removeTarget !== null}
        onClose={() => setRemoveTarget(null)}
        title={t('team.remove')}
        description={
          removeTarget ? t('team.removeConfirm', { name: removeTarget.user.name }) : undefined
        }
        closeLabel={t('common.close')}
        footer={
          <>
            <Button variant="ghost" onClick={() => setRemoveTarget(null)}>
              {t('common.cancel')}
            </Button>
            <Button variant="danger" loading={removing} onClick={() => void removeMember()}>
              {t('common.delete')}
            </Button>
          </>
        }
      >
        {actionError ? <Alert variant="danger">{actionError}</Alert> : null}
      </Dialog>

      <Dialog
        open={revokeTarget !== null}
        onClose={() => setRevokeTarget(null)}
        title={t('team.revoke')}
        description={
          revokeTarget
            ? t('team.expires', { when: formatRelativeTime(revokeTarget.expiresAt, locale) })
            : undefined
        }
        closeLabel={t('common.close')}
        footer={
          <>
            <Button variant="ghost" onClick={() => setRevokeTarget(null)}>
              {t('common.cancel')}
            </Button>
            <Button variant="danger" loading={revoking} onClick={() => void revokeInvitation()}>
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
