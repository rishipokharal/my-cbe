import React from 'react';
import { cn } from '../../lib/cn';

type BadgeVariant = 'neutral' | 'positive' | 'negative' | 'amber';

const styles: Record<BadgeVariant, string> = {
  neutral:
    'bg-[var(--bg-elevated)] text-[var(--text-secondary)] border border-[var(--border-subtle)]',
  positive:
    'bg-[var(--positive-soft)] text-[var(--positive)] border border-[var(--positive-border)]',
  negative:
    'bg-[var(--negative-soft)] text-[var(--negative)] border border-[var(--negative-border)]',
  amber:
    'bg-[var(--amber-soft)] text-[var(--amber)] border border-[#f59e0b]/30',
};

export function Badge({
  variant = 'neutral',
  className,
  children,
}: {
  variant?: BadgeVariant;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium tabular-nums whitespace-nowrap',
        styles[variant],
        className
      )}
    >
      {children}
    </span>
  );
}
