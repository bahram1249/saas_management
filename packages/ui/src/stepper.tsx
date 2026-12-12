import { Check } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from './cn';

export interface StepItem {
  title: ReactNode;
  description?: ReactNode;
}

export function Stepper({
  steps,
  current,
  className,
}: {
  steps: StepItem[];
  current: number;
  className?: string;
}) {
  return (
    <ol className={cn('flex w-full items-start gap-2', className)}>
      {steps.map((step, index) => {
        const complete = index < current;
        const active = index === current;
        return (
          <li key={index} className="flex min-w-0 flex-1 flex-col gap-2">
            <div className="flex items-center gap-2">
              <span
                aria-current={active ? 'step' : undefined}
                className={cn(
                  'flex size-7 shrink-0 items-center justify-center rounded-full border text-xs font-semibold',
                  complete
                    ? 'border-accent bg-accent text-white'
                    : active
                      ? 'border-accent bg-accent-soft text-accent-ink'
                      : 'border-line bg-surface text-ink-faint',
                )}
              >
                {complete ? <Check className="size-3.5" /> : index + 1}
              </span>
              <span
                className={cn(
                  'hidden text-xs font-medium sm:block',
                  active ? 'text-ink' : complete ? 'text-ink-soft' : 'text-ink-faint',
                )}
              >
                {step.title}
              </span>
              {index < steps.length - 1 ? (
                <span
                  className={cn('h-px flex-1', complete ? 'bg-accent/50' : 'bg-line')}
                  aria-hidden
                />
              ) : null}
            </div>
            {step.description ? (
              <span className="text-[11px] leading-5 text-ink-muted">{step.description}</span>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}
