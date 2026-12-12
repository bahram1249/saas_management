'use client';

import { Check, Copy } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { cn } from './cn';

export function CodeValue({
  value,
  label,
  className,
  copyable = true,
  copyLabel = 'Copy',
  copiedLabel = 'Copied',
}: {
  value: string;
  label?: ReactNode;
  className?: string;
  copyable?: boolean;
  copyLabel?: string;
  copiedLabel?: string;
}) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className={cn('space-y-1.5', className)}>
      {label ? <p className="text-xs font-medium text-ink-muted">{label}</p> : null}
      <div className="flex items-center gap-2 rounded-md border border-line bg-surface-2 px-3 py-2">
        <bdi
          dir="ltr"
          className="min-w-0 flex-1 overflow-x-auto whitespace-nowrap text-start font-mono text-xs text-ink"
        >
          {value}
        </bdi>
        {copyable ? (
          <button
            type="button"
            onClick={copy}
            aria-label={copied ? copiedLabel : copyLabel}
            className="shrink-0 rounded p-1 text-ink-muted transition-colors hover:bg-surface-3 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/50"
          >
            {copied ? <Check className="size-3.5 text-success" /> : <Copy className="size-3.5" />}
          </button>
        ) : null}
      </div>
    </div>
  );
}

export function Avatar({ name, className }: { name: string; className?: string }) {
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');
  return (
    <span
      aria-hidden
      className={cn(
        'flex size-9 shrink-0 items-center justify-center rounded-full bg-accent-soft text-xs font-semibold text-accent-ink',
        className,
      )}
    >
      {initials || '?'}
    </span>
  );
}
