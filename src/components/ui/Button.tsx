import { Loader2 } from 'lucide-react';
import type { ButtonHTMLAttributes, ReactNode } from 'react';

export type ButtonVariant = 'primary' | 'coral' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  children: ReactNode;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-[var(--accent-primary)] text-[var(--on-accent-primary)] hover:bg-[var(--accent-primary-hover)] border border-transparent',
  coral:
    'bg-[var(--accent-streak)] text-[var(--on-accent-streak)] hover:bg-[var(--accent-streak-hover)] border border-transparent',
  secondary:
    'bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-control)] hover:border-[var(--border-strong)]',
  ghost:
    'bg-transparent text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] border border-transparent',
  danger: 'bg-[var(--status-danger)] text-white border border-transparent hover:opacity-90',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'min-h-[40px] px-3.5 text-[13px] rounded-[var(--radius-pill)] gap-1.5',
  md: 'min-h-[44px] px-5 text-[14px] rounded-[var(--radius-pill)] gap-2',
  lg: 'min-h-[50px] px-6 text-[15px] rounded-[var(--radius-pill)] gap-2',
};

export function buttonClasses(
  variant: ButtonVariant = 'primary',
  size: ButtonSize = 'md',
  className = '',
) {
  return `pressable inline-flex items-center justify-center font-semibold cursor-pointer select-none disabled:opacity-48 disabled:pointer-events-none ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`;
}

export function iconButtonClasses(variant: ButtonVariant = 'ghost', className = '') {
  return `pressable inline-flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-[var(--radius-pill)] cursor-pointer select-none disabled:opacity-48 disabled:pointer-events-none ${VARIANT_CLASSES[variant]} ${className}`;
}

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled,
  className = '',
  type = 'button',
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={buttonClasses(variant, size, className)}
      {...rest}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
      {children}
    </button>
  );
}

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  variant?: ButtonVariant;
  children: ReactNode;
}

export function IconButton({
  label,
  variant = 'ghost',
  className = '',
  type = 'button',
  children,
  ...rest
}: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={iconButtonClasses(variant, className)}
      {...rest}
    >
      {children}
    </button>
  );
}
