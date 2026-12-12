import type { ReactNode } from 'react';
import { cn } from './cn';

export interface FormFieldProps {
  label: ReactNode;
  htmlFor?: string;
  hint?: ReactNode;
  error?: string | null;
  required?: boolean;
  optionalLabel?: string;
  className?: string;
  children: ReactNode;
}

export function FormField({
  label,
  htmlFor,
  hint,
  error,
  required,
  optionalLabel,
  className,
  children,
}: FormFieldProps) {
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={htmlFor} className="text-sm font-medium text-ink">
          {label}
          {required ? (
            <span className="ms-1 text-danger" aria-hidden>
              *
            </span>
          ) : null}
        </label>
        {!required && optionalLabel ? (
          <span className="text-xs text-ink-faint">{optionalLabel}</span>
        ) : null}
      </div>
      {children}
      {hint && !error ? <p className="text-xs leading-5 text-ink-muted">{hint}</p> : null}
      {error ? (
        <p className="text-xs leading-5 text-danger" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
