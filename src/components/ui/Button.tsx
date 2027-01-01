import React from 'react';
import { cn } from '../../lib/cn';

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'positive';
type ButtonSize = 'sm' | 'md' | 'lg' | 'icon';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    'bg-[var(--text-primary)] text-[var(--bg-canvas)] hover:opacity-90 font-bold shadow-sm',
  secondary:
    'bg-[var(--bg-elevated)] text-[var(--text-primary)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-card-hover)] font-bold',
  ghost:
    'bg-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] font-semibold',
  danger:
    'bg-[var(--negative-soft)] text-[var(--negative)] border border-[var(--negative-border)] hover:brightness-110 font-bold',
  positive:
    'bg-[#30d158] text-[#041308] hover:bg-[#4be070] font-bold shadow-[0_4px_16px_rgba(48,209,88,0.24)] hover:shadow-[0_6px_22px_rgba(48,209,88,0.36)]',
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: 'min-h-[38px] px-3.5 text-xs rounded-full gap-1.5',
  md: 'min-h-[44px] px-5 text-sm rounded-full gap-2',
  lg: 'min-h-[46px] px-6 text-sm rounded-full gap-2',
  icon: 'h-10 w-10 rounded-full justify-center',
};

export function Button({
  variant = 'secondary',
  size = 'md',
  className,
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        'inline-flex items-center justify-center whitespace-nowrap transition-all duration-150 cursor-pointer disabled:opacity-45 disabled:pointer-events-none active:scale-[0.96] hover:-translate-y-[1px]',
        variantClasses[variant],
        sizeClasses[size],
        className
      )}
      {...props}
    />
  );
}
