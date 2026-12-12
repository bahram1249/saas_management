'use client';

import { useState } from 'react';
import { FolderKanban, Plus } from 'lucide-react';
import {
  Alert,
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
  LogViewer,
  PageHeader,
  Skeleton,
  Sparkline,
  StatCard,
  StatusPill,
  Stepper,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeadCell,
  TableRow,
  Tabs,
  toast,
} from '@abarhost/ui';
import { useI18n } from '@abarhost/localization/react';

const swatches = [
  ['--canvas', 'canvas'],
  ['--surface', 'surface'],
  ['--surface-2', 'surface-2'],
  ['--ink', 'ink'],
  ['--ink-muted', 'ink-muted'],
  ['--accent', 'accent'],
  ['--success', 'success'],
  ['--warning', 'warning'],
  ['--danger', 'danger'],
  ['--info', 'info'],
];

export function DesignShowcase() {
  const { t } = useI18n();
  const [dialogOpen, setDialogOpen] = useState(false);

  return (
    <div className="space-y-8">
      <PageHeader title={t('design.title')} description={t('design.subtitle')} />

      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-ink">{t('design.colors')}</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {swatches.map(([variable, name]) => (
            <div key={name} className="overflow-hidden rounded-lg border border-line bg-surface">
              <div className="h-14" style={{ backgroundColor: `hsl(var(${variable}))` }} />
              <p className="px-2 py-1.5 font-mono text-[10px] text-ink-muted" dir="ltr">
                {name}
              </p>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-ink">{t('design.typography')}</h2>
        <Card>
          <CardContent className="space-y-2">
            <p className="text-2xl font-semibold text-ink">استقرار بدون پیچیدگی</p>
            <p className="text-base text-ink">متن اصلی با ارتفاع خط مناسب برای فارسی</p>
            <p className="text-sm text-ink-soft">متن ثانویه و توضیحات</p>
            <p className="text-xs text-ink-muted">برچسب‌ها و راهنما</p>
            <p className="font-mono text-xs text-ink" dir="ltr">
              api.example.com
            </p>
          </CardContent>
        </Card>
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-ink">{t('design.buttons')}</h2>
        <div className="flex flex-wrap gap-2">
          <Button>Primary</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="outline">Outline</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="danger">Danger</Button>
          <Button variant="danger-outline">Danger outline</Button>
          <Button loading>Loading</Button>
          <Button disabled>Disabled</Button>
          <Button size="icon" aria-label="add">
            <Plus />
          </Button>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-ink">{t('design.inputs')}</h2>
        <Card>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <FormField label="ایمیل" htmlFor="demo-email" hint="راهنمای فیلد" required>
              <Input id="demo-email" type="email" dir="ltr" />
            </FormField>
            <FormField label="خطا" htmlFor="demo-error" error="این مقدار معتبر نیست">
              <Input id="demo-error" aria-invalid="true" />
            </FormField>
          </CardContent>
        </Card>
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-ink">{t('design.statuses')}</h2>
        <div className="flex flex-wrap gap-2">
          {['RUNNING', 'PROVISIONING', 'UNHEALTHY', 'FAILED', 'STOPPED', 'SUSPENDED'].map(
            (status) => (
              <StatusPill key={status} status={status} label={status} />
            ),
          )}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-ink">{t('design.cards')}</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <StatCard label="پروژه‌ها" value="۱۲" icon={FolderKanban} />
          <StatCard label="سرویس‌ها" value="۰" tone="info" />
          <StatCard label="اعضا" value="۳" tone="success" />
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-ink">{t('design.states')}</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <EmptyState icon={FolderKanban} title="هیچ پروژه‌ای نیست" description="توضیح حالت خالی" />
          <div className="space-y-2 rounded-xl border border-line bg-surface p-5">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-8 w-20" />
            <Skeleton className="h-3 w-44" />
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Alert variant="success">عملیات با موفقیت انجام شد.</Alert>
          <Alert variant="warning">این عملیات قابل بازگشت نیست.</Alert>
          <Alert variant="danger">خطایی رخ داد. دوباره تلاش کنید.</Alert>
          <Alert variant="info">اطلاعات تکمیلی برای شما.</Alert>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-ink">{t('design.technical')}</h2>
        <CodeValue value="postgresql://user:password@db:5432/app" label="DATABASE_URL" />
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-ink">{t('design.tables')}</h2>
        <Tabs
          items={[
            {
              id: 'overview',
              label: 'نمای کلی',
              content: (
                <Table>
                  <TableHead>
                    <TableRow>
                      <TableHeadCell>نام</TableHeadCell>
                      <TableHeadCell>وضعیت</TableHeadCell>
                      <TableHeadCell>عملیات</TableHeadCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    <TableRow>
                      <TableCell>نمونه سرویس</TableCell>
                      <TableCell>
                        <StatusPill status="RUNNING" label="در حال اجرا" />
                      </TableCell>
                      <TableCell>
                        <bdi dir="ltr" className="font-mono text-xs">
                          db.internal:5432
                        </bdi>
                      </TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              ),
            },
            {
              id: 'settings',
              label: 'تنظیمات',
              content: <p className="text-sm text-ink-muted">محتوای تب تنظیمات</p>,
            },
          ]}
        />
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-ink">{t('design.stepper')}</h2>
        <Card>
          <CardContent className="space-y-6">
            <Stepper
              current={1}
              steps={[
                { title: 'نوع سرویس' },
                { title: 'پیکربندی', description: 'منابع و شبکه' },
                { title: 'بررسی و پرداخت' },
              ]}
            />
            <Sparkline data={[2, 4, 3, 6, 5, 8, 7, 9]} label="نمونه نمودار" />
          </CardContent>
        </Card>
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-ink">{t('design.logs')}</h2>
        <LogViewer
          title="build.log"
          lines={[
            { timestamp: '12:01:04', level: 'system', message: '> preparing build environment' },
            { timestamp: '12:01:12', level: 'info', message: '> installed dependencies in 8.2s' },
            { timestamp: '12:01:18', level: 'warn', message: '> deprecated peer dependency' },
            { timestamp: '12:01:25', level: 'error', message: '> example error line' },
          ]}
        />
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-ink">{t('design.dialogs')}</h2>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => setDialogOpen(true)}>{t('design.openDialog')}</Button>
          <Button variant="secondary" onClick={() => toast.success(t('settings.saved'))}>
            {t('design.toast')}
          </Button>
        </div>
        <Dialog
          open={dialogOpen}
          onClose={() => setDialogOpen(false)}
          title="نمونه دیالوگ"
          description="ساختار دیالوگ با فوکوس و بسته‌شدن با Escape."
          footer={
            <>
              <Button variant="ghost" onClick={() => setDialogOpen(false)}>
                انصراف
              </Button>
              <Button onClick={() => setDialogOpen(false)}>تأیید</Button>
            </>
          }
        >
          <FormField label="نام" htmlFor="dialog-name">
            <Input id="dialog-name" />
          </FormField>
        </Dialog>
      </section>
    </div>
  );
}
