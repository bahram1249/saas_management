import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from './cn';

export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = 'accent',
  className,
}: {
  label: ReactNode;
  value: ReactNode;
  hint?: ReactNode;
  icon?: LucideIcon;
  tone?: 'accent' | 'success' | 'warning' | 'info';
  className?: string;
}) {
  const toneClasses = {
    accent: 'bg-accent-soft text-accent-ink',
    success: 'bg-success-soft text-success-ink',
    warning: 'bg-warning-soft text-warning-ink',
    info: 'bg-info-soft text-info-ink',
  }[tone];

  return (
    <div className={cn('rounded-xl border border-line bg-surface p-5 shadow-xs', className)}>
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-medium text-ink-muted">{label}</p>
        {Icon ? (
          <span className={cn('flex size-8 items-center justify-center rounded-lg', toneClasses)}>
            <Icon className="size-4" />
          </span>
        ) : null}
      </div>
      <p className="mt-3 text-2xl font-semibold tracking-tight text-ink tabular-nums">{value}</p>
      {hint ? <p className="mt-1 text-xs text-ink-muted">{hint}</p> : null}
    </div>
  );
}
