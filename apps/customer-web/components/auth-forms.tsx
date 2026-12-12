'use client';

import { Eye, EyeOff } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import type { MeResponse, WorkspaceSummary } from '@abarhost/contracts';
import { Alert, Button, FormField, Input } from '@abarhost/ui';
import { useI18n } from '@abarhost/localization/react';
import { browserApi } from '@/lib/client-api';
import { errorText } from '@/lib/errors';
import { LOCALE_COOKIE, WORKSPACE_COOKIE } from '@/lib/cookie-names';
import { setClientCookie } from '@/lib/cookies-client';
import { isLocale } from '@abarhost/localization';

interface AuthResult {
  user: MeResponse['user'];
  workspaces: WorkspaceSummary[];
}

function useAuthSuccess() {
  const router = useRouter();

  return function complete(result: AuthResult, next?: string) {
    if (isLocale(result.user.locale)) setClientCookie(LOCALE_COOKIE, result.user.locale);
    if (!next && result.workspaces[0]) {
      setClientCookie(WORKSPACE_COOKIE, result.workspaces[0].id);
    }
    const target = next && next.startsWith('/') && !next.startsWith('//') ? next : '/dashboard';
    router.push(target);
    router.refresh();
  };
}

function PasswordInput({
  id,
  value,
  onChange,
  autoComplete,
  placeholder,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: string;
  placeholder?: string;
}) {
  const { t } = useI18n();
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <Input
        id={id}
        type={visible ? 'text' : 'password'}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        autoComplete={autoComplete}
        placeholder={placeholder}
        className="pe-10"
        dir="ltr"
        required
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? t('common.hidePassword') : t('common.showPassword')}
        className="absolute inset-y-0 end-0 flex w-10 items-center justify-center text-ink-faint hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/50"
      >
        {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  );
}

export function LoginForm({ next }: { next?: string }) {
  const { t, locale } = useI18n();
  const complete = useAuthSuccess();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setPending(true);
    try {
      const result = await browserApi.post<AuthResult>('/auth/login', { email, password });
      complete(result, next);
    } catch (err) {
      setError(errorText(locale, err));
      setPending(false);
    }
  }

  const linkSuffix = next ? `?next=${encodeURIComponent(next)}` : '';
  const inputDir = locale === 'fa' ? 'ltr' : undefined;

  return (
    <div className="rounded-2xl border border-line bg-surface p-6 shadow-sm sm:p-7">
      <div className="mb-5 space-y-1">
        <h1 className="text-xl font-semibold tracking-tight text-ink">{t('auth.login.title')}</h1>
        <p className="text-sm text-ink-muted">{t('auth.login.subtitle')}</p>
      </div>
      <form onSubmit={submit} className="space-y-4" noValidate>
        {error ? <Alert variant="danger">{error}</Alert> : null}
        <FormField label={t('auth.login.email')} htmlFor="email" required>
          <Input
            id="email"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            autoComplete="email"
            dir={inputDir}
            required
          />
        </FormField>
        <FormField label={t('auth.login.password')} htmlFor="password" required>
          <PasswordInput
            id="password"
            value={password}
            onChange={setPassword}
            autoComplete="current-password"
          />
        </FormField>
        <div className="flex justify-end">
          <Link
            href={`/forgot-password${linkSuffix}`}
            className="text-xs font-medium text-accent hover:underline"
          >
            {t('auth.login.forgot')}
          </Link>
        </div>
        <Button type="submit" className="w-full" loading={pending}>
          {t('auth.login.submit')}
        </Button>
      </form>
      <p className="mt-5 text-center text-xs text-ink-muted">
        {t('auth.login.noAccount')}{' '}
        <Link href={`/register${linkSuffix}`} className="font-medium text-accent hover:underline">
          {t('auth.login.registerLink')}
        </Link>
      </p>
    </div>
  );
}

export function RegisterForm({ next }: { next?: string }) {
  const { t, locale } = useI18n();
  const complete = useAuthSuccess();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setPending(true);
    try {
      const result = await browserApi.post<AuthResult>('/auth/register', { name, email, password });
      complete(result, next);
    } catch (err) {
      setError(errorText(locale, err));
      setPending(false);
    }
  }

  const linkSuffix = next ? `?next=${encodeURIComponent(next)}` : '';
  const inputDir = locale === 'fa' ? 'ltr' : undefined;

  return (
    <div className="rounded-2xl border border-line bg-surface p-6 shadow-sm sm:p-7">
      <div className="mb-5 space-y-1">
        <h1 className="text-xl font-semibold tracking-tight text-ink">
          {t('auth.register.title')}
        </h1>
        <p className="text-sm text-ink-muted">{t('auth.register.subtitle')}</p>
      </div>
      <form onSubmit={submit} className="space-y-4" noValidate>
        {error ? <Alert variant="danger">{error}</Alert> : null}
        <FormField label={t('auth.register.name')} htmlFor="name" required>
          <Input
            id="name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            autoComplete="name"
            required
          />
        </FormField>
        <FormField label={t('auth.login.email')} htmlFor="email" required>
          <Input
            id="email"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            autoComplete="email"
            dir={inputDir}
            required
          />
        </FormField>
        <FormField
          label={t('auth.login.password')}
          htmlFor="password"
          hint={t('auth.passwordHint')}
          required
        >
          <PasswordInput
            id="password"
            value={password}
            onChange={setPassword}
            autoComplete="new-password"
          />
        </FormField>
        <Button type="submit" className="w-full" loading={pending}>
          {t('auth.register.submit')}
        </Button>
        <p className="text-center text-[11px] leading-5 text-ink-faint">
          {t('auth.register.terms')}
        </p>
      </form>
      <p className="mt-4 text-center text-xs text-ink-muted">
        {t('auth.register.hasAccount')}{' '}
        <Link href={`/login${linkSuffix}`} className="font-medium text-accent hover:underline">
          {t('auth.register.loginLink')}
        </Link>
      </p>
    </div>
  );
}

export function ForgotPasswordForm() {
  const { t, locale } = useI18n();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [devToken, setDevToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setPending(true);
    try {
      const result = await browserApi.post<{ ok: boolean; devToken?: string }>(
        '/auth/forgot-password',
        { email },
      );
      setSent(true);
      setDevToken(result.devToken ?? null);
    } catch (err) {
      setError(errorText(locale, err));
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="rounded-2xl border border-line bg-surface p-6 shadow-sm sm:p-7">
      <div className="mb-5 space-y-1">
        <h1 className="text-xl font-semibold tracking-tight text-ink">{t('auth.forgot.title')}</h1>
        <p className="text-sm text-ink-muted">{t('auth.forgot.subtitle')}</p>
      </div>
      {sent ? (
        <div className="space-y-4">
          <Alert variant="success">{t('auth.forgot.sent')}</Alert>
          {devToken ? (
            <div className="space-y-2 rounded-lg border border-dashed border-line bg-surface-2 p-3">
              <p className="text-xs font-medium text-ink-muted">Development reset link</p>
              <Link
                href={`/reset-password?token=${encodeURIComponent(devToken)}`}
                className="block break-all font-mono text-xs text-accent hover:underline"
                dir="ltr"
              >
                /reset-password?token={devToken.slice(0, 18)}…
              </Link>
            </div>
          ) : null}
          <Link
            href="/login"
            className="block text-center text-xs font-medium text-accent hover:underline"
          >
            {t('auth.forgot.backToLogin')}
          </Link>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4" noValidate>
          {error ? <Alert variant="danger">{error}</Alert> : null}
          <FormField label={t('auth.login.email')} htmlFor="email" required>
            <Input
              id="email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="email"
              dir="ltr"
              required
            />
          </FormField>
          <Button type="submit" className="w-full" loading={pending}>
            {t('auth.forgot.submit')}
          </Button>
          <Link
            href="/login"
            className="block text-center text-xs font-medium text-accent hover:underline"
          >
            {t('auth.forgot.backToLogin')}
          </Link>
        </form>
      )}
    </div>
  );
}

export function ResetPasswordForm({ token }: { token: string }) {
  const { t, locale } = useI18n();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    if (password !== confirm) {
      setError(t('errors.VALIDATION_FAILED'));
      return;
    }
    setPending(true);
    try {
      await browserApi.post('/auth/reset-password', { token, password });
      setSuccess(true);
    } catch (err) {
      setError(errorText(locale, err));
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="rounded-2xl border border-line bg-surface p-6 shadow-sm sm:p-7">
      <div className="mb-5 space-y-1">
        <h1 className="text-xl font-semibold tracking-tight text-ink">{t('auth.reset.title')}</h1>
        <p className="text-sm text-ink-muted">{t('auth.reset.subtitle')}</p>
      </div>
      {success ? (
        <div className="space-y-4">
          <Alert variant="success">{t('auth.reset.success')}</Alert>
          <Link
            href="/login"
            className="block text-center text-xs font-medium text-accent hover:underline"
          >
            {t('auth.register.loginLink')}
          </Link>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4" noValidate>
          {error ? <Alert variant="danger">{error}</Alert> : null}
          <FormField
            label={t('settings.newPassword')}
            htmlFor="password"
            hint={t('auth.passwordHint')}
            required
          >
            <PasswordInput
              id="password"
              value={password}
              onChange={setPassword}
              autoComplete="new-password"
            />
          </FormField>
          <FormField label={t('auth.reset.confirm')} htmlFor="confirm" required>
            <PasswordInput
              id="confirm"
              value={confirm}
              onChange={setConfirm}
              autoComplete="new-password"
            />
          </FormField>
          <Button type="submit" className="w-full" loading={pending}>
            {t('auth.reset.submit')}
          </Button>
        </form>
      )}
    </div>
  );
}
