'use client';

import { ShieldCheck } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import type { MeResponse } from '@abarhost/contracts';
import { Alert, Brand, Button, Card, CardContent, FormField, Input } from '@abarhost/ui';
import { useI18n } from '@abarhost/localization/react';
import { browserApi } from '@/lib/client-api';
import { errorText } from '@/lib/errors';
import { LOCALE_COOKIE } from '@/lib/cookie-names';
import { setClientCookie } from '@/lib/cookies-client';

export function AdminLoginForm({ denied }: { denied: boolean }) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(denied ? t('admin.accessDenied') : null);
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setPending(true);
    try {
      await browserApi.post('/auth/login', { email, password });
      const me = await browserApi.get<MeResponse>('/auth/me');
      if (!me.user.isPlatformAdmin) {
        await browserApi.post('/auth/logout');
        setError(t('admin.accessDenied'));
        setPending(false);
        return;
      }
      setClientCookie(LOCALE_COOKIE, me.user.locale === 'en' ? 'en' : 'fa');
      router.push('/');
      router.refresh();
    } catch (err) {
      setError(errorText(locale, err));
      setPending(false);
    }
  }

  return (
    <div className="auth-surface flex min-h-dvh flex-col items-center justify-center gap-6 px-4 py-10">
      <Brand name={t('common.appName')} tagline={t('admin.title')} />
      <Card className="w-full max-w-md">
        <CardContent className="p-6">
          <div className="mb-5 flex items-start gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent-ink">
              <ShieldCheck className="size-4" />
            </span>
            <div className="space-y-1">
              <h1 className="text-xl font-semibold tracking-tight text-ink">
                {t('admin.login.title')}
              </h1>
              <p className="text-sm leading-6 text-ink-muted">{t('admin.login.subtitle')}</p>
            </div>
          </div>
          <form onSubmit={submit} className="space-y-4" noValidate>
            {error ? <Alert variant="danger">{error}</Alert> : null}
            <FormField label={t('common.email')} htmlFor="email" required>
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
            <FormField label={t('auth.login.password')} htmlFor="password" required>
              <Input
                id="password"
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="current-password"
                dir="ltr"
                required
              />
            </FormField>
            <Button type="submit" className="w-full" loading={pending}>
              {t('admin.login.submit')}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
