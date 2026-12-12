'use client';

import { Toaster as SonnerToaster, toast } from 'sonner';
import { cn } from './cn';

export function Toaster({ className }: { className?: string }) {
  return (
    <SonnerToaster
      position="bottom-center"
      closeButton
      duration={4000}
      className={cn(className)}
      toastOptions={{
        classNames: {
          toast: '!rounded-xl !border !border-line !bg-surface !text-ink !shadow-md',
          title: '!text-sm !font-medium',
          description: '!text-xs !text-ink-muted',
          closeButton: '!border-line !bg-surface !text-ink-muted',
          actionButton: '!bg-accent !text-white',
          cancelButton: '!bg-surface-2 !text-ink',
        },
      }}
    />
  );
}

export { toast };
