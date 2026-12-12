import { cva, type VariantProps } from 'class-variance-authority';
import type { HTMLAttributes } from 'react';
import { cn } from './cn';

const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium',
  {
    variants: {
      tone: {
        neutral: 'bg-surface-2 text-ink-soft',
        accent: 'bg-accent-soft text-accent-ink',
        success: 'bg-success-soft text-success-ink',
        warning: 'bg-warning-soft text-warning-ink',
        danger: 'bg-danger-soft text-danger-ink',
        info: 'bg-info-soft text-info-ink',
        outline: 'border border-line text-ink-soft',
      },
    },
    defaultVariants: { tone: 'neutral' },
  },
);

export interface BadgeProps
  extends HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, tone, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ tone }), className)} {...props} />;
}

export const statusTone: Record<
  string,
  'neutral' | 'success' | 'warning' | 'danger' | 'info' | 'accent'
> = {
  PRODUCTION: 'success',
  STAGING: 'warning',
  DEVELOPMENT: 'info',
  ACTIVE: 'success',
  RUNNING: 'success',
  SUCCEEDED: 'success',
  ONLINE: 'success',
  PAID: 'success',
  PENDING: 'warning',
  PROVISIONING: 'info',
  QUEUED: 'neutral',
  BUILDING: 'info',
  STARTING: 'info',
  VERIFYING: 'info',
  UNHEALTHY: 'warning',
  GRACE: 'warning',
  RENEWING: 'warning',
  DEGRADED: 'warning',
  FAILED: 'danger',
  ERROR: 'danger',
  OFFLINE: 'danger',
  SUSPENDED: 'danger',
  EXPIRED: 'danger',
  REVOKED: 'danger',
  STOPPED: 'neutral',
  CANCELLED: 'neutral',
  DELETED: 'neutral',
};

export function StatusPill({
  status,
  label,
  className,
}: {
  status: string;
  label?: string;
  className?: string;
}) {
  const tone = statusTone[status] ?? 'neutral';
  const dot = {
    neutral: 'bg-ink-faint',
    success: 'bg-success',
    warning: 'bg-warning',
    danger: 'bg-danger',
    info: 'bg-info',
    accent: 'bg-accent',
  }[tone];
  return (
    <Badge tone={tone} className={className}>
      <span className={cn('size-1.5 rounded-full', dot)} aria-hidden />
      {label ?? status}
    </Badge>
  );
}
