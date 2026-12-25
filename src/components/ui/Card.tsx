import type { HTMLAttributes, ReactNode } from 'react';

interface SurfaceCardProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  padding?: 'sm' | 'md' | 'lg';
}

const PADDING_MAP = {
  sm: 'p-3',
  md: 'p-4',
  lg: 'p-5',
} as const;

export function SurfaceCard({
  children,
  padding = 'md',
  className = '',
  ...rest
}: SurfaceCardProps) {
  return (
    <div
      className={`glass-surface rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--surface-card)] shadow-[var(--shadow-card)] ${PADDING_MAP[padding]} ${className}`}
      {...rest}
    >
      {children}
    </div>
  );
}

interface StatTileProps {
  label: string;
  value: string | number;
  delta?: string;
  accent?: 'default' | 'primary' | 'streak';
}

export function StatTile({ label, value, delta, accent = 'default' }: StatTileProps) {
  const valueColor =
    accent === 'primary'
      ? 'text-[var(--accent-primary)]'
      : accent === 'streak'
        ? 'text-[var(--accent-streak-ink)]'
        : 'text-[var(--text-primary)]';

  return (
    <SurfaceCard padding="sm" className="flex flex-col gap-1 sm:p-4">
      <span className="truncate text-[11px] font-medium text-[var(--text-secondary)] sm:text-[12px]">
        {label}
      </span>
      <div className="flex items-baseline gap-1.5 sm:gap-2">
        <span
          className={`font-mono-num text-[20px] font-bold tracking-tight sm:text-[24px] ${valueColor}`}
        >
          {value}
        </span>
        {delta && (
          <span className="rounded-[var(--radius-pill)] bg-[var(--accent-primary-soft)] px-2 py-0.5 font-mono-num text-[11px] font-semibold text-[var(--accent-primary)]">
            {delta}
          </span>
        )}
      </div>
    </SurfaceCard>
  );
}
