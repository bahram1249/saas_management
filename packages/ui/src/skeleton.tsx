import { cn } from './cn';

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={cn('animate-pulse rounded-md bg-surface-3 motion-reduce:animate-none', className)}
    />
  );
}

export function SkeletonCard() {
  return (
    <div className="rounded-xl border border-line bg-surface p-5 shadow-xs">
      <Skeleton className="h-4 w-24" />
      <Skeleton className="mt-3 h-8 w-16" />
      <Skeleton className="mt-3 h-3 w-32" />
    </div>
  );
}
