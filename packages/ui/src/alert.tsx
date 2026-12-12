import { AlertCircle, CheckCircle2, Info, TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from './cn';

type AlertVariant = 'info' | 'success' | 'warning' | 'danger';

const styles: Record<AlertVariant, { className: string; icon: ReactNode }> = {
  info: {
    className: 'border-info/25 bg-info-soft text-info-ink',
    icon: <Info className="size-4" />,
  },
  success: {
    className: 'border-success/25 bg-success-soft text-success-ink',
    icon: <CheckCircle2 className="size-4" />,
  },
  warning: {
    className: 'border-warning/30 bg-warning-soft text-warning-ink',
    icon: <TriangleAlert className="size-4" />,
  },
  danger: {
    className: 'border-danger/25 bg-danger-soft text-danger-ink',
    icon: <AlertCircle className="size-4" />,
  },
};

export function Alert({
  variant = 'info',
  title,
  children,
  className,
}: {
  variant?: AlertVariant;
  title?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  const style = styles[variant];
  return (
    <div
      role={variant === 'danger' ? 'alert' : 'status'}
      className={cn(
        'flex items-start gap-3 rounded-lg border p-3 text-sm',
        style.className,
        className,
      )}
    >
      <span className="mt-0.5 shrink-0">{style.icon}</span>
      <div className="min-w-0 space-y-1">
        {title ? <p className="font-medium">{title}</p> : null}
        {children ? <div className="leading-6 opacity-90">{children}</div> : null}
      </div>
    </div>
  );
}
