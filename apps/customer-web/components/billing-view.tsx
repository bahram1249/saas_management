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

type Plan = {
  id: string;
  key: string;
  name: string;
  description: string | null;
  monthlyPriceIrr: string;
  annualPriceIrr: string;
  cpuMillicores: number;
  memoryMb: number;
  storageMb: number;
  projectsLimit: number;
  servicesLimit: number;
  domainsLimit: number;
  membersLimit: number;
};

type Subscription = {
  id: string;
  status: string;
  priceIrr: string;
  currentPeriodStart: string;
  currentPeriodEnd: string;
  cancelAtPeriodEnd: boolean;
  graceEndsAt: string | null;
  plan: Plan;
};

type Invoice = {
  id: string;
  number: string;
  status: string;
  totalIrr: string;
  dueAt: string | null;
  paidAt: string | null;
  createdAt: string;
  items: Array<{ id: string; description: string; amountIrr: string }>;
};

export type BillingSummary = {
  balanceIrr: string;
  payments: Payment[];
  plans: Plan[];
  subscription: Subscription | null;
  invoices: Invoice[];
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

  async function choosePlan(plan: Plan) {
    setBusy(`plan-${plan.id}`);
    setError(null);
    try {
      await browserApi.post(
        `/workspaces/${workspaceId}/billing/${initial.subscription ? 'change-plan' : 'subscribe'}`,
        { planId: plan.id, interval: 'MONTHLY' },
      );
      toast.success(t('billing.planUpdated'));
      router.refresh();
    } catch (caught) {
      setError(errorText(language, caught));
    } finally {
      setBusy(null);
    }
  }

  async function payInvoice(invoice: Invoice) {
    setBusy(`invoice-${invoice.id}`);
    setError(null);
    try {
      await browserApi.post(`/workspaces/${workspaceId}/billing/invoices/${invoice.id}/pay`, {});
      toast.success(t('billing.invoicePaid'));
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
          <CardTitle>{t('billing.subscription')}</CardTitle>
          <p className="mt-1 text-xs text-ink-muted">
            {initial.subscription
              ? t('billing.currentPlan', { plan: initial.subscription.plan.name })
              : t('billing.noSubscription')}
          </p>
        </CardHeader>
        <CardContent className="grid gap-3 pt-4 md:grid-cols-2 xl:grid-cols-3">
          {initial.plans.map((plan) => {
            const current = initial.subscription?.plan.id === plan.id;
            return (
              <div key={plan.id} className="flex flex-col gap-3 rounded-xl border border-line p-4">
                <p className="flex items-center gap-2 text-sm font-semibold text-ink">
                  {plan.name}
                  {current ? <Badge tone="accent">{t('billing.current')}</Badge> : null}
                </p>
                <p className="text-lg font-semibold text-ink">
                  {formatMoneyIrr(plan.monthlyPriceIrr, language)}
                  <span className="ms-1 text-xs font-normal text-ink-muted">
                    {t('billing.perMonth')}
                  </span>
                </p>
                <ul className="space-y-1 text-[11px] text-ink-muted">
                  <li>
                    {t('billing.planCpu', { cpu: plan.cpuMillicores, memory: plan.memoryMb })}
                  </li>
                  <li>{t('billing.planStorage', { storage: plan.storageMb })}</li>
                  <li>
                    {t('billing.planLimits', {
                      projects: plan.projectsLimit,
                      services: plan.servicesLimit,
                      domains: plan.domainsLimit,
                    })}
                  </li>
                </ul>
                <Button
                  size="sm"
                  variant={current ? 'ghost' : 'secondary'}
                  disabled={current || !canTopUp}
                  loading={busy === `plan-${plan.id}`}
                  onClick={() => void choosePlan(plan)}
                >
                  {current ? t('billing.current') : t('billing.choosePlan')}
                </Button>
              </div>
            );
          })}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t('billing.invoices')}</CardTitle>
        </CardHeader>
        <CardContent className="pt-4">
          {initial.invoices.length === 0 ? (
            <p className="text-xs text-ink-muted">{t('billing.noInvoices')}</p>
          ) : (
            <div className="divide-y divide-line">
              {initial.invoices.map((invoice) => (
                <div
                  key={invoice.id}
                  className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <p className="flex flex-wrap items-center gap-2 text-sm text-ink">
                      <bdi dir="ltr" className="font-mono text-xs">
                        {invoice.number}
                      </bdi>
                      <StatusPill
                        status={invoice.status}
                        label={t(`billing.invoiceStatus.${invoice.status}`)}
                      />
                    </p>
                    <p className="mt-1 text-[11px] text-ink-muted">
                      {formatRelativeTime(invoice.createdAt, language)} ·{' '}
                      {formatMoneyIrr(invoice.totalIrr, language)}
                    </p>
                  </div>
                  {invoice.status === 'OPEN' && canTopUp ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      loading={busy === `invoice-${invoice.id}`}
                      onClick={() => void payInvoice(invoice)}
                    >
                      {t('billing.payInvoice')}
                    </Button>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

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
