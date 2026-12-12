import { cn } from './cn';

export function BrandMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex size-9 items-center justify-center rounded-xl bg-accent text-white shadow-sm',
        className,
      )}
      aria-hidden
    >
      <svg viewBox="0 0 24 24" fill="none" className="size-5">
        <path
          d="M6.5 17.25h10.25a3.75 3.75 0 0 0 .55-7.46 5.5 5.5 0 0 0-10.7-.9A4.38 4.38 0 0 0 6.5 17.25Z"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="0.95"
        />
        <path
          d="M8.25 13.5h7.5M10.5 10.5h3"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          opacity="0.7"
        />
      </svg>
    </span>
  );
}

export function Brand({
  name,
  tagline,
  className,
}: {
  name: string;
  tagline?: string;
  className?: string;
}) {
  return (
    <span className={cn('flex items-center gap-2.5', className)}>
      <BrandMark />
      <span className="flex flex-col leading-tight">
        <span className="text-sm font-semibold tracking-tight text-ink">{name}</span>
        {tagline ? <span className="text-[11px] text-ink-muted">{tagline}</span> : null}
      </span>
    </span>
  );
}
