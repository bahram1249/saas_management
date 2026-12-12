'use client';

import { Save } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import type { MeResponse, WorkspaceSummary } from '@abarhost/contracts';
import {
  Alert,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  FormField,
  Input,
  PageHeader,
  Select,
} from '@abarhost/ui';
import { formatDate } from '@abarhost/localization';
import { useI18n } from '@abarhost/localization/react';
import { browserApi } from '@/lib/client-api';
import { errorText, fieldError } from '@/lib/errors';
import { LOCALE_COOKIE } from '@/lib/cookie-names';
import { setClientCookie } from '@/lib/cookies-client';
import { ThemeSelect } from './theme';

const timezones = ['Asia/Tehran', 'UTC', 'Asia/Dubai', 'Europe/London', 'America/New_York'];

export function SettingsView({ me, workspace }: { me: MeResponse; workspace: WorkspaceSummary }) {
  const { t, locale, dictionary } = useI18n();
  const router = useRouter();
  const canManageWorkspace = workspace.role === 'OWNER' || workspace.role === 'ADMIN';
  const dict = dictionary as unknown as Record<string, string>;

  const [name, setName] = useState(me.user.name);
  const [userLocale, setUserLocale] = useState(locale);
  const [timezone, setTimezone] = useState(me.user.timezone);
  const [profilePending, setProfilePending] = useState(false);
  const [profileSaved, setProfileSaved] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);

  const [workspaceName, setWorkspaceName] = useState(workspace.name);
  const [workspaceSlug, setWorkspaceSlug] = useState(workspace.slug);
  const [workspacePending, setWorkspacePending] = useState(false);
  const [workspaceSaved, setWorkspaceSaved] = useState(false);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);
  const [slugError, setSlugError] = useState<string | null>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordPending, setPasswordPending] = useState(false);
  const [passwordSaved, setPasswordSaved] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setProfileError(null);
    setNameError(null);
    setProfileSaved(false);
    setProfilePending(true);
    try {
      await browserApi.patch('/auth/me', { name: name.trim(), locale: userLocale, timezone });
      if (userLocale !== locale) setClientCookie(LOCALE_COOKIE, userLocale);
      setProfileSaved(true);
      router.refresh();
    } catch (err) {
      setProfileError(errorText(locale, err));
      setNameError(fieldError(err, 'name', locale));
    } finally {
      setProfilePending(false);
    }
  }

  async function saveWorkspace(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setWorkspaceError(null);
    setSlugError(null);
    setWorkspaceSaved(false);
    setWorkspacePending(true);
    try {
      await browserApi.patch(`/workspaces/${workspace.id}`, {
        name: workspaceName.trim(),
        slug: workspaceSlug.trim().toLowerCase(),
      });
      setWorkspaceSaved(true);
      router.refresh();
    } catch (err) {
      setWorkspaceError(errorText(locale, err));
      setSlugError(fieldError(err, 'slug', locale));
    } finally {
      setWorkspacePending(false);
    }
  }

  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPasswordError(null);
    setPasswordSaved(false);
    if (newPassword !== confirmPassword) {
      setPasswordError(t('errors.VALIDATION_FAILED'));
      return;
    }
    setPasswordPending(true);
    try {
      await browserApi.post('/auth/change-password', { currentPassword, newPassword });
      setPasswordSaved(true);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      setPasswordError(errorText(locale, err));
    } finally {
      setPasswordPending(false);
    }
  }

  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader title={t('settings.title')} description={t('settings.subtitle')} />

      <Card>
        <CardHeader>
          <CardTitle>{t('settings.profile')}</CardTitle>
          <CardDescription>{t('settings.profileDesc')}</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={saveProfile} className="space-y-4">
            {profileSaved ? <Alert variant="success">{t('settings.saved')}</Alert> : null}
            {profileError ? <Alert variant="danger">{profileError}</Alert> : null}
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                label={t('settings.name')}
                htmlFor="profile-name"
                error={nameError}
                required
              >
                <Input
                  id="profile-name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  required
                />
              </FormField>
              <FormField
                label={t('settings.email')}
                htmlFor="profile-email"
                hint={t('settings.emailFixed')}
              >
                <Input id="profile-email" value={me.user.email} dir="ltr" disabled readOnly />
              </FormField>
              <FormField label={t('settings.locale')} htmlFor="profile-locale">
                <Select
                  id="profile-locale"
                  value={userLocale}
                  onChange={(event) => setUserLocale(event.target.value as typeof userLocale)}
                >
                  <option value="fa">فارسی</option>
                  <option value="en">English</option>
                </Select>
              </FormField>
              <FormField label={t('settings.timezone')} htmlFor="profile-timezone">
                <Select
                  id="profile-timezone"
                  value={timezone}
                  onChange={(event) => setTimezone(event.target.value)}
                >
                  {[...new Set([timezone, ...timezones])].map((zone) => (
                    <option key={zone} value={zone}>
                      {zone}
                    </option>
                  ))}
                </Select>
              </FormField>
            </div>
            <div className="flex justify-end">
              <Button type="submit" loading={profilePending}>
                <Save />
                {t('common.save')}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t('settings.appearance')}</CardTitle>
          <CardDescription>{t('settings.appearanceDesc')}</CardDescription>
        </CardHeader>
        <CardContent>
          <ThemeSelect
            labels={{
              light: t('common.theme.light'),
              dark: t('common.theme.dark'),
              system: t('common.theme.system'),
            }}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t('settings.workspace')}</CardTitle>
          <CardDescription>{t('settings.workspaceDesc')}</CardDescription>
        </CardHeader>
        <CardContent>
          {canManageWorkspace ? (
            <form onSubmit={saveWorkspace} className="space-y-4">
              {workspaceSaved ? <Alert variant="success">{t('settings.saved')}</Alert> : null}
              {workspaceError ? <Alert variant="danger">{workspaceError}</Alert> : null}
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label={t('settings.workspaceName')} htmlFor="workspace-name" required>
                  <Input
                    id="workspace-name"
                    value={workspaceName}
                    onChange={(event) => setWorkspaceName(event.target.value)}
                    required
                  />
                </FormField>
                <FormField
                  label={t('settings.workspaceSlug')}
                  htmlFor="workspace-slug"
                  error={slugError}
                >
                  <Input
                    id="workspace-slug"
                    value={workspaceSlug}
                    onChange={(event) => setWorkspaceSlug(event.target.value)}
                    dir="ltr"
                    className="font-mono text-xs"
                  />
                </FormField>
              </div>
              <div className="flex justify-end">
                <Button type="submit" loading={workspacePending}>
                  <Save />
                  {t('common.save')}
                </Button>
              </div>
            </form>
          ) : (
            <div className="space-y-2 text-sm text-ink-soft">
              <p>
                {t('settings.workspaceName')}:{' '}
                <span className="font-medium text-ink">{workspace.name}</span>
              </p>
              <p>
                {t('settings.workspaceSlug')}:{' '}
                <bdi dir="ltr" className="font-mono text-xs">
                  {workspace.slug}
                </bdi>
              </p>
              <p className="text-xs text-ink-muted">
                {t('settings.roleInfo', {
                  role: dict[`common.${workspace.role.toLowerCase()}`] ?? workspace.role,
                })}
              </p>
              <Alert variant="info">{t('settings.adminOnly')}</Alert>
            </div>
          )}
          <p className="mt-4 text-[11px] text-ink-muted">
            {t('common.created')}: {formatDate(workspace.createdAt, locale)}
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t('settings.security')}</CardTitle>
          <CardDescription>{t('settings.securityDesc')}</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={changePassword} className="space-y-4">
            {passwordSaved ? (
              <Alert variant="success">{t('settings.passwordChanged')}</Alert>
            ) : null}
            {passwordError ? <Alert variant="danger">{passwordError}</Alert> : null}
            <FormField label={t('settings.currentPassword')} htmlFor="current-password" required>
              <Input
                id="current-password"
                type="password"
                value={currentPassword}
                onChange={(event) => setCurrentPassword(event.target.value)}
                autoComplete="current-password"
                dir="ltr"
                required
              />
            </FormField>
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                label={t('settings.newPassword')}
                htmlFor="new-password"
                hint={t('auth.passwordHint')}
                required
              >
                <Input
                  id="new-password"
                  type="password"
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                  autoComplete="new-password"
                  dir="ltr"
                  required
                />
              </FormField>
              <FormField label={t('auth.reset.confirm')} htmlFor="confirm-password" required>
                <Input
                  id="confirm-password"
                  type="password"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  autoComplete="new-password"
                  dir="ltr"
                  required
                />
              </FormField>
            </div>
            <div className="flex justify-end">
              <Button type="submit" variant="secondary" loading={passwordPending}>
                {t('settings.changePassword')}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
