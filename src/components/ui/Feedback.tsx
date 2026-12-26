import { AlertTriangle, CheckCircle2, Info, RefreshCw, WifiOff } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from './Button';
import { SurfaceCard } from './Card';

type BannerTone = 'info' | 'warning' | 'danger' | 'success';

interface InlineBannerProps {
  tone?: BannerTone;
  children: ReactNode;
  action?: ReactNode;
  role?: 'status' | 'alert';
}

const TONE_MAP: Record<
  BannerTone,
  { border: string; bg: string; iconColor: string; icon: typeof Info }
> = {
  info: {
    border: 'border-[var(--border-strong)]',
    bg: 'bg-[var(--surface-card)]',
    iconColor: 'text-[var(--text-secondary)]',
    icon: Info,
  },
  warning: {
    border: 'border-[var(--status-warning)]',
    bg: 'bg-[var(--surface-card)]',
    iconColor: 'text-[var(--status-warning)]',
    icon: AlertTriangle,
  },
  danger: {
    border: 'border-[var(--status-danger)]',
    bg: 'bg-[var(--surface-card)]',
    iconColor: 'text-[var(--status-danger-text)]',
    icon: AlertTriangle,
  },
  success: {
    border: 'border-[var(--status-success)]',
    bg: 'bg-[var(--accent-primary-soft)]',
    iconColor: 'text-[var(--status-success)]',
    icon: CheckCircle2,
  },
};

export function InlineBanner({ tone = 'info', children, action, role }: InlineBannerProps) {
  const { border, bg, iconColor, icon: ToneIcon } = TONE_MAP[tone];
  return (
    <div
      role={role}
      className={`tab-enter flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-md)] border px-4 py-3 text-[13px] text-[var(--text-primary)] ${border} ${bg}`}
    >
      <div className="flex items-start gap-2.5">
        <ToneIcon className={`mt-0.5 h-4 w-4 shrink-0 ${iconColor}`} aria-hidden="true" />
        <div className="leading-snug">{children}</div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export function SyncStatusDot({
  state,
}: {
  state: 'idle' | 'syncing' | 'offline' | 'error';
}) {
  if (state === 'idle') return null;

  if (state === 'offline') {
    return (
      <output className="inline-flex items-center gap-1.5 rounded-[var(--radius-pill)] bg-[var(--surface-subtle)] px-2.5 py-1 text-[11px] font-semibold text-[var(--status-warning)]">
        <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Çevrimdışı</span>
      </output>
    );
  }

  const label = state === 'syncing' ? 'Eşitleniyor' : 'Eşitleme hatası';
  const dotColor =
    state === 'syncing' ? 'bg-[var(--accent-primary)] animate-pulse' : 'bg-[var(--status-danger)]';

  return (
    <output className="inline-flex items-center gap-1.5 rounded-[var(--radius-pill)] bg-[var(--surface-subtle)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-secondary)]">
      <span className={`h-2 w-2 rounded-full ${dotColor}`} aria-hidden="true" />
      <span>{label}</span>
    </output>
  );
}

interface EmptyStateProps {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}

export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <SurfaceCard padding="lg" className="tab-enter flex flex-col items-center py-10 text-center">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-[var(--radius-pill)] bg-[var(--surface-subtle)] text-[var(--text-secondary)]">
        {icon}
      </div>
      <h2 className="text-[16px] font-semibold text-[var(--text-primary)]">{title}</h2>
      <p className="mt-1 max-w-[320px] text-[13px] text-[var(--text-secondary)]">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </SurfaceCard>
  );
}

export function SkeletonLoader({ count = 3 }: { count?: number }) {
  const keys = Array.from({ length: Math.max(0, count) }, (_, i) => `s-${i}`);
  return (
    <div className="flex flex-col gap-3" aria-busy="true" aria-label="Yükleniyor">
      {keys.map((key) => (
        <div
          key={key}
          className="skeleton-shimmer h-[76px] w-full rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--surface-card)]"
        />
      ))}
    </div>
  );
}

export function ErrorState({
  title = 'Bir sorun oluştu',
  message,
  onRetry,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <SurfaceCard
      padding="lg"
      className="flex flex-col items-center border-[var(--status-danger)] py-8 text-center"
    >
      <AlertTriangle className="mb-2 h-6 w-6 text-[var(--status-danger)]" aria-hidden="true" />
      <h2 className="text-[16px] font-semibold text-[var(--text-primary)]">{title}</h2>
      <p className="mt-1 max-w-[340px] text-[13px] text-[var(--text-secondary)]">{message}</p>
      {onRetry && (
        <Button variant="secondary" size="sm" className="mt-4" onClick={onRetry}>
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Yeniden Dene</span>
        </Button>
      )}
    </SurfaceCard>
  );
}
