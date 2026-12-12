'use client';

import { useEffect, useRef } from 'react';
import { cn } from './cn';

export type LogLevel = 'info' | 'warn' | 'error' | 'debug' | 'system';

export interface LogLine {
  id?: string;
  timestamp?: string;
  level?: LogLevel;
  message: string;
}

const levelClass: Record<LogLevel, string> = {
  info: 'text-ink-soft',
  warn: 'text-warning',
  error: 'text-danger',
  debug: 'text-ink-faint',
  system: 'text-info',
};

export function LogViewer({
  lines,
  title,
  emptyLabel = 'No logs',
  autoScroll = true,
  className,
}: {
  lines: LogLine[];
  title?: string;
  emptyLabel?: string;
  autoScroll?: boolean;
  className?: string;
}) {
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (autoScroll) endRef.current?.scrollIntoView({ block: 'end' });
  }, [lines, autoScroll]);

  return (
    <div className={cn('overflow-hidden rounded-lg border border-line bg-[#0b0d12]', className)}>
      {title ? (
        <div className="flex items-center justify-between border-b border-white/10 px-3 py-2">
          <span className="text-xs font-medium text-white/70">{title}</span>
          <span className="font-mono text-[10px] text-white/40" dir="ltr">
            {lines.length}
          </span>
        </div>
      ) : null}
      <div
        className="max-h-72 overflow-auto p-3 text-start font-mono text-[11px] leading-5"
        dir="ltr"
        role="log"
        aria-live="polite"
      >
        {lines.length === 0 ? (
          <p className="text-white/40">{emptyLabel}</p>
        ) : (
          lines.map((line, index) => (
            <div key={line.id ?? index} className="flex gap-2">
              {line.timestamp ? (
                <span className="shrink-0 text-white/35">{line.timestamp}</span>
              ) : null}
              <span className={levelClass[line.level ?? 'info']}>{line.message}</span>
            </div>
          ))
        )}
        <div ref={endRef} />
      </div>
    </div>
  );
}
