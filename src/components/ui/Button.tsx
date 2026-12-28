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
    'bg-[var(--cta-fill)] text-[var(--cta-text)] border border-[var(--cta-border)] hover:bg-[var(--brand-subtle)] hover:text-[var(--brand-text)] hover:border-[var(--brand-text)] active:bg-[var(--brand-subtle)] active:text-[var(--brand-text)]',
  coral:
    'bg-[var(--cta-fill)] text-[var(--cta-text)] border border-[var(--cta-border)] hover:bg-[var(--brand-subtle)] hover:text-[var(--brand-text)] hover:border-[var(--brand-text)] active:bg-[var(--brand-subtle)] active:text-[var(--brand-text)]',
  secondary:
    'bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-control)] hover:border-[var(--brand-text)] hover:bg-[var(--brand-subtle)] active:bg-[var(--brand-subtle)]',
  ghost:
    'bg-transparent text-[var(--text-secondary)] hover:bg-[var(--brand-subtle)] hover:text-[var(--text-primary)] active:bg-[var(--brand-subtle)] border border-transparent',
  danger:
    'bg-[var(--status-danger)] text-[var(--on-status-danger)] border border-transparent hover:bg-[var(--surface-card)] hover:text-[var(--status-danger)] hover:border-[var(--status-danger)] active:bg-[var(--surface-card)]',
};

const DISABLED_CLASSES =
  'disabled:pointer-events-none disabled:bg-[var(--bg-surface)] disabled:text-[var(--text-secondary)] disabled:border-[var(--border-control)] disabled:hover:bg-[var(--bg-surface)] disabled:hover:text-[var(--text-secondary)]';

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'type-body min-h-[var(--control-h)] px-3.5 rounded-[var(--radius-pill)] gap-1.5',
  md: 'type-body min-h-[var(--control-h)] px-5 rounded-[var(--radius-pill)] gap-2',
  lg: 'type-body min-h-[var(--control-h)] px-6 rounded-none gap-2',
};

export function buttonClasses(
  variant: ButtonVariant = 'primary',
  size: ButtonSize = 'md',
  className = '',
) {
  return `pressable inline-flex items-center justify-center font-semibold cursor-pointer select-none ${DISABLED_CLASSES} ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`;
}

export function iconButtonClasses(variant: ButtonVariant = 'ghost', className = '') {
  return `pressable inline-flex h-[var(--control-h)] w-[var(--control-h)] shrink-0 items-center justify-center rounded-[var(--radius-pill)] cursor-pointer select-none ${DISABLED_CLASSES} ${VARIANT_CLASSES[variant]} ${className}`;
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
