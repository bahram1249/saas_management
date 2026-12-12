'use client';

import { useRef, useState, type ReactNode } from 'react';
import { cn } from './cn';

export interface TabItem {
  id: string;
  label: ReactNode;
  content: ReactNode;
  disabled?: boolean;
}

export function Tabs({
  items,
  defaultId,
  value,
  onValueChange,
  className,
}: {
  items: TabItem[];
  defaultId?: string;
  value?: string;
  onValueChange?: (id: string) => void;
  className?: string;
}) {
  const [internal, setInternal] = useState(defaultId ?? items[0]?.id ?? '');
  const activeId = value ?? internal;
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});

  function select(id: string) {
    if (value === undefined) setInternal(id);
    onValueChange?.(id);
  }

  function onKeyDown(event: React.KeyboardEvent, index: number) {
    const enabled = items.filter((item) => !item.disabled);
    const current = enabled.findIndex((item) => item.id === items[index]?.id);
    let next: number | null = null;
    if (event.key === 'ArrowRight') next = (current + 1) % enabled.length;
    if (event.key === 'ArrowLeft') next = (current - 1 + enabled.length) % enabled.length;
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = enabled.length - 1;
    if (next === null) return;
    event.preventDefault();
    const target = enabled[next];
    if (target) {
      select(target.id);
      refs.current[target.id]?.focus();
    }
  }

  const active = items.find((item) => item.id === activeId) ?? items[0];

  return (
    <div className={cn('space-y-4', className)}>
      <div
        role="tablist"
        aria-orientation="horizontal"
        className="flex gap-1 overflow-x-auto border-b border-line"
      >
        {items.map((item, index) => (
          <button
            key={item.id}
            ref={(element) => {
              refs.current[item.id] = element;
            }}
            type="button"
            role="tab"
            id={`tab-${item.id}`}
            aria-selected={item.id === active?.id}
            aria-controls={`panel-${item.id}`}
            tabIndex={item.id === active?.id ? 0 : -1}
            disabled={item.disabled}
            onClick={() => select(item.id)}
            onKeyDown={(event) => onKeyDown(event, index)}
            className={cn(
              '-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/50 disabled:opacity-40',
              item.id === active?.id
                ? 'border-accent font-medium text-accent-ink'
                : 'border-transparent text-ink-muted hover:text-ink',
            )}
          >
            {item.label}
          </button>
        ))}
      </div>
      {active ? (
        <div role="tabpanel" id={`panel-${active.id}`} aria-labelledby={`tab-${active.id}`}>
          {active.content}
        </div>
      ) : null}
    </div>
  );
}
