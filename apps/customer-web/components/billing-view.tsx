'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { CreditCard, Wallet } from 'lucide-react';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  FormField,
  Input,
  StatusPill,
  toast,
} from '@abarhost/ui';
import { formatMoneyIrr, formatRelativeTime, isLocale } from '@abarhost/localization';
import { useI18n } from '@abarhost/localization/react';
import { browserApi } from '@/lib/client-api';
import { errorText } from '@/lib/errors';

type Payment = {
  id: string;
  amountIrr: string;
  status: 'PENDING' | 'SUCCEEDED' | 'FAILED' | 'REFUNDED';
  method: 'GATEWAY' | 'MANUAL';
  paidAt: string | null;
  createdAt: string;
  simulator: {
    ref: string;
    exp: number;
    success: { status: 'SUCCESS'; signature: string };
    failure: { status: 'FAILED'; signature: string };
  } | null;
};

export type BillingSummary = {
  balanceIrr: string;
  payments: Payment[];
};

export function BillingView({
  workspaceId,
  initial,
  role,
}: {
  workspaceId: string;
  initial: BillingSummary;
  role: string;
}) {
  const { t, locale } = useI18n();
  const language = isLocale(locale) ? locale : 'fa';
  const router = useRouter();
  const canTopUp = role === 'OWNER' || role === 'ADMIN';
  const [amountToman, setAmountToman] = useState('100000');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [payment, setPayment] = useState<Payment | null>(
    initial.payments.find((item) => item.status === 'PENDING' && item.simulator) ?? null,
  );

  async function startTopUp(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy('topup');
    setError(null);
    try {
      const response = await browserApi.post<Payment>(`/workspaces/${workspaceId}/billing/topups`, {
        amountIrr: Number(amountToman) * 10,
      });
      setPayment(response);
      toast.success(t('billing.topupCreated'));
      router.refresh();
    } catch (caught) {
      setError(errorText(language, caught));
    } finally {
      setBusy(null);
    }
  }

  async function settle(outcome: 'success' | 'failure') {
    if (!payment?.simulator) return;
    setBusy(outcome);
    setError(null);
    try {
      await browserApi.post('/payments/simulator/callback', {
        ref: payment.simulator.ref,
        status: payment.simulator[outcome].status,
        exp: payment.simulator.exp,
        signature: payment.simulator[outcome].signature,
      });
      toast.success(
        outcome === 'success' ? t('billing.paymentSucceeded') : t('billing.paymentFailed'),
      );
      setPayment(null);
      router.refresh();
    } catch (caught) {
      setError(errorText(language, caught));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle>{t('billing.balance')}</CardTitle>
            <Wallet className="size-5 text-accent" />
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold text-ink">
              {formatMoneyIrr(initial.balanceIrr, language)}
            </p>
            <p className="mt-1 text-xs text-ink-muted">{t('billing.balanceHint')}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle>{t('billing.topup')}</CardTitle>
            <CreditCard className="size-5 text-accent" />
          </CardHeader>
          <CardContent>
            {canTopUp ? (
              <form onSubmit={startTopUp} className="space-y-3">
                <FormField label={t('billing.amountToman')} htmlFor="topup-amount" required>
                  <Input
                    id="topup-amount"
                    type="number"
                    min={1000}
                    step={1000}
                    value={amountToman}
                    onChange={(event) => setAmountToman(event.target.value)}
                    dir="ltr"
                    required
                  />
                </FormField>
                <div className="flex flex-wrap gap-2">
                  {[50000, 100000, 500000].map((preset) => (
                    <Button
                      key={preset}
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => setAmountToman(String(preset))}
                    >
                      {formatMoneyIrr(preset * 10, language)}
                    </Button>
                  ))}
                </div>
                <Button type="submit" size="sm" loading={busy === 'topup'}>
                  {t('billing.createTopup')}
                </Button>
              </form>
            ) : (
              <p className="text-xs text-ink-muted">{t('billing.adminOnly')}</p>
            )}
          </CardContent>
        </Card>
      </div>

      {error ? <Alert variant="danger">{error}</Alert> : null}

      {payment ? (
        <Card>
          <CardHeader>
            <CardTitle>{t('billing.simulatorTitle')}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm text-ink-muted">
              {t('billing.simulatorDesc', { amount: formatMoneyIrr(payment.amountIrr, language) })}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button loading={busy === 'success'} onClick={() => void settle('success')}>
                {t('billing.simulateSuccess')}
              </Button>
              <Button
                variant="danger"
                loading={busy === 'failure'}
                onClick={() => void settle('failure')}
              >
                {t('billing.simulateFailure')}
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>{t('billing.payments')}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {initial.payments.length === 0 ? (
            <p className="py-4 text-sm text-ink-muted">{t('billing.noPayments')}</p>
          ) : (
            <div className="divide-y divide-line">
              {initial.payments.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <p className="flex items-center gap-2 text-sm font-medium text-ink">
                      <bdi dir="ltr">{formatMoneyIrr(item.amountIrr, language)}</bdi>
                      <StatusPill status={item.status} label={t(`billing.status.${item.status}`)} />
                      {item.method === 'GATEWAY' ? (
                        <Badge tone="outline">{t('billing.simulatorBadge')}</Badge>
                      ) : null}
                    </p>
                    <p className="mt-1 text-[11px] text-ink-muted">
                      {formatRelativeTime(item.createdAt, language)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
