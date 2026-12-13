'use client';

import { Save } from 'lucide-react';
import { useState } from 'react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  FormField,
  Input,
  toast,
} from '@abarhost/ui';
import { formatMoneyIrr } from '@abarhost/localization';
import { useI18n } from '@abarhost/localization/react';
import { browserApi } from '@/lib/client-api';
import { errorText } from '@/lib/errors';

export interface AdminPlan {
  id: string;
  key: string;
  name: string;
  monthlyPriceIrr: string;
  annualPriceIrr: string;
  cpuMillicores: number;
  memoryMb: number;
  storageMb: number;
  projectsLimit: number;
  servicesLimit: number;
  domainsLimit: number;
  membersLimit: number;
  isActive: boolean;
}

export function PlansView({ initial }: { initial: AdminPlan[] }) {
  const { t, locale } = useI18n();
  const [plans, setPlans] = useState(initial);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function update(planId: string, patch: Partial<AdminPlan>) {
    setPlans((current) =>
      current.map((plan) => (plan.id === planId ? { ...plan, ...patch } : plan)),
    );
  }

  async function save(plan: AdminPlan) {
    setBusy(plan.id);
    setError(null);
    try {
      await browserApi.patch(`/admin/plans/${plan.id}`, {
        name: plan.name,
        monthlyPriceIrr: Number(plan.monthlyPriceIrr),
        annualPriceIrr: Number(plan.annualPriceIrr),
        cpuMillicores: Number(plan.cpuMillicores),
        memoryMb: Number(plan.memoryMb),
        storageMb: Number(plan.storageMb),
        projectsLimit: Number(plan.projectsLimit),
        servicesLimit: Number(plan.servicesLimit),
        domainsLimit: Number(plan.domainsLimit),
        membersLimit: Number(plan.membersLimit),
        isActive: plan.isActive,
      });
      toast.success(t('adminPlans.saved'));
    } catch (caught) {
      setError(errorText(locale, caught));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-4">
      {error ? <p className="text-sm text-danger">{error}</p> : null}
      <div className="grid gap-4 xl:grid-cols-2">
        {plans.map((plan) => (
          <Card key={plan.id}>
            <CardHeader className="flex-row items-center justify-between">
              <div>
                <CardTitle>{plan.name}</CardTitle>
                <p className="mt-1 font-mono text-[11px] text-ink-muted" dir="ltr">
                  {plan.key}
                </p>
              </div>
              <Badge tone={plan.isActive ? 'success' : 'neutral'}>
                {plan.isActive ? t('common.enabled') : t('common.disabled')}
              </Badge>
            </CardHeader>
            <CardContent className="space-y-3 pt-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <FormField label={t('adminPlans.monthly')} htmlFor={`monthly-${plan.id}`}>
                  <Input
                    id={`monthly-${plan.id}`}
                    type="number"
                    dir="ltr"
                    value={plan.monthlyPriceIrr}
                    onChange={(event) => update(plan.id, { monthlyPriceIrr: event.target.value })}
                  />
                </FormField>
                <FormField label={t('adminPlans.annual')} htmlFor={`annual-${plan.id}`}>
                  <Input
                    id={`annual-${plan.id}`}
                    type="number"
                    dir="ltr"
                    value={plan.annualPriceIrr}
                    onChange={(event) => update(plan.id, { annualPriceIrr: event.target.value })}
                  />
                </FormField>
                <FormField label={t('adminPlans.cpu')} htmlFor={`cpu-${plan.id}`}>
                  <Input
                    id={`cpu-${plan.id}`}
                    type="number"
                    dir="ltr"
                    value={plan.cpuMillicores}
                    onChange={(event) =>
                      update(plan.id, { cpuMillicores: Number(event.target.value) })
                    }
                  />
                </FormField>
                <FormField label={t('adminPlans.memory')} htmlFor={`memory-${plan.id}`}>
                  <Input
                    id={`memory-${plan.id}`}
                    type="number"
                    dir="ltr"
                    value={plan.memoryMb}
                    onChange={(event) => update(plan.id, { memoryMb: Number(event.target.value) })}
                  />
                </FormField>
                <FormField label={t('adminPlans.projects')} htmlFor={`projects-${plan.id}`}>
                  <Input
                    id={`projects-${plan.id}`}
                    type="number"
                    dir="ltr"
                    value={plan.projectsLimit}
                    onChange={(event) =>
                      update(plan.id, { projectsLimit: Number(event.target.value) })
                    }
                  />
                </FormField>
                <FormField label={t('adminPlans.services')} htmlFor={`services-${plan.id}`}>
                  <Input
                    id={`services-${plan.id}`}
                    type="number"
                    dir="ltr"
                    value={plan.servicesLimit}
                    onChange={(event) =>
                      update(plan.id, { servicesLimit: Number(event.target.value) })
                    }
                  />
                </FormField>
              </div>
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs text-ink-muted">
                  {formatMoneyIrr(plan.monthlyPriceIrr, 'fa')} / {t('adminPlans.month')}
                </p>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => update(plan.id, { isActive: !plan.isActive })}
                  >
                    {plan.isActive ? t('adminPlans.disable') : t('adminPlans.enable')}
                  </Button>
                  <Button size="sm" loading={busy === plan.id} onClick={() => void save(plan)}>
                    <Save />
                    {t('common.save')}
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
