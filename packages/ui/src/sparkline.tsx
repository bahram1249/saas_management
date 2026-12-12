import { cn } from './cn';

export function Sparkline({
  data,
  label,
  className,
  height = 40,
}: {
  data: number[];
  label: string;
  className?: string;
  height?: number;
}) {
  if (data.length < 2) {
    return (
      <div
        className={cn(
          'flex h-10 items-center justify-center rounded-md border border-dashed border-line text-[11px] text-ink-faint',
          className,
        )}
        style={{ height }}
      >
        —
      </div>
    );
  }
  const width = 160;
  const max = Math.max(...data);
  const min = Math.min(...data);
  const span = max - min || 1;
  const points = data.map((value, index) => {
    const x = (index / (data.length - 1)) * width;
    const y = height - ((value - min) / span) * (height - 6) - 3;
    return `${x.toFixed(2)},${y.toFixed(2)}`;
  });
  const area = `M0,${height} L${points.join(' L')} L${width},${height} Z`;

  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`0 0 ${width} ${height}`}
      className={cn('h-10 w-full text-accent', className)}
      preserveAspectRatio="none"
    >
      <path d={area} fill="currentColor" opacity="0.08" />
      <polyline
        points={points.join(' ')}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
  );
}
