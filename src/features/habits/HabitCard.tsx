import { NumericStepper, SurfaceCard } from '@/components/ui';
import { formatNumberTr, stateFor } from '@shared/domain';
import type { Checkin, Habit } from '@shared/schemas';
import { Link } from '@tanstack/react-router';
import { AlertTriangle, Check, Users } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

interface HabitCardProps {
  habit: Habit;
  day: string;
  checkins: readonly Checkin[];
  weekStart: 0 | 1;
  onLog: (habitId: string, value: number) => void;
  onResetBiriken?: (habitId: string) => void;
}

export function HabitCard({
  habit,
  day,
  checkins,
  weekStart,
  onLog,
  onResetBiriken,
}: HabitCardProps) {
  const resolved = stateFor(habit, day, checkins, weekStart);
  const isDone = resolved.status === 'done';
  const isExceeded = resolved.status === 'over_limit';
  const [justCompleted, setJustCompleted] = useState(false);
  const celebrateTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (celebrateTimerRef.current !== null) {
        window.clearTimeout(celebrateTimerRef.current);
      }
    };
  }, []);

  const handleCheckToggle = () => {
    if (!isDone) {
      setJustCompleted(true);
      if (celebrateTimerRef.current !== null) {
        window.clearTimeout(celebrateTimerRef.current);
      }
      celebrateTimerRef.current = window.setTimeout(() => {
        setJustCompleted(false);
      }, 320);
    } else {
      setJustCompleted(false);
    }
    onLog(habit.id, isDone ? 0 : 1);
  };

  const dynamicStep =
    resolved.target >= 1000 ? 250 : resolved.target >= 100 ? 25 : resolved.target >= 20 ? 5 : 1;

  const scheduleMeta =
    resolved.durationDays != null && resolved.dayIndex != null
      ? `Gün ${resolved.dayIndex}/${resolved.durationDays}`
      : habit.schedule.type === 'daily'
        ? 'Her gün'
        : habit.schedule.type === 'weekly_quota'
          ? `Haftada ${habit.schedule.timesPerWeek} gün`
          : `${habit.schedule.days.length} seçili gün`;

  return (
    <SurfaceCard
      padding="md"
      className={`hover-lift flex flex-col gap-3 transition-colors ${
        isExceeded ? 'border-[var(--status-danger)]' : isDone ? 'border-[var(--brand-text)]' : ''
      }`}
    >
      <div className="flex items-center justify-between gap-3">
        <Link to="/habits/$habitId" params={{ habitId: habit.id }} className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h3 className="truncate type-section font-semibold text-[var(--text-primary)]">
              {habit.name}
            </h3>
            {isDone && (
              <span className="inline-flex items-center gap-1 type-caption font-semibold text-[var(--brand-text)]">
                <Check className="h-3.5 w-3.5" strokeWidth={2.25} aria-hidden="true" />
                Tamam
              </span>
            )}
            {habit.groupId && (
              <Users
                className="h-3.5 w-3.5 shrink-0 text-[var(--text-secondary)]"
                strokeWidth={1.75}
                aria-label="Ortak grup alışkanlığı"
              />
            )}
          </div>
          <p className="mt-0.5 type-caption text-[var(--text-secondary)]">{scheduleMeta}</p>
        </Link>

        {habit.tracking === 'check' ? (
          <button
            type="button"
            aria-label={isDone ? `${habit.name} tamamlandı, geri al` : `${habit.name} tamamla`}
            aria-pressed={isDone}
            onClick={handleCheckToggle}
            className={`pressable relative flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-[var(--radius-pill)] border cursor-pointer ${
              justCompleted ? 'check-pop' : ''
            } ${
              isDone
                ? 'border-[var(--cta-border)] bg-[var(--cta-fill)] text-[var(--cta-text)]'
                : 'border-[var(--border-control)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:border-[var(--brand-text)]'
            }`}
          >
            {justCompleted && (
              <span
                aria-hidden="true"
                className="check-ripple pointer-events-none absolute inset-0 rounded-[var(--radius-pill)] border-2 border-[var(--accent-primary)]"
              />
            )}
            <svg
              viewBox="0 0 24 24"
              className="h-5 w-5"
              fill="none"
              stroke="currentColor"
              strokeWidth={2.25}
              strokeLinecap="square"
              strokeLinejoin="miter"
              aria-hidden="true"
            >
              <path
                d="M5 13l4 4L19 7"
                strokeDasharray={24}
                strokeDashoffset={isDone ? 0 : 24}
                style={{
                  opacity: isDone ? 1 : 1,
                  transition:
                    'stroke-dashoffset 200ms var(--ease-out), opacity 150ms var(--ease-out)',
                }}
              />
            </svg>
          </button>
        ) : (
          <NumericStepper
            label={habit.name}
            value={resolved.value}
            step={dynamicStep}
            unit={habit.unit}
            onChange={(next) => onLog(habit.id, next)}
          />
        )}
      </div>

      {habit.tracking === 'quantity' && (
        <div className="flex flex-col gap-2">
          <div className="h-1.5 w-full overflow-hidden rounded-none border border-[var(--border-control)] bg-[var(--progress-empty)]">
            <div
              className={`h-full w-full origin-left rounded-none ${
                isExceeded
                  ? 'bg-[var(--status-danger)]'
                  : resolved.progressRatio >= 1
                    ? 'progress-shimmer bg-[var(--progress-fill)]'
                    : 'bg-[var(--progress-fill)]'
              }`}
              style={{
                transform: `scaleX(${Math.max(0, Math.min(1, resolved.progressRatio))})`,
                transition: 'transform 240ms var(--ease-out)',
              }}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 type-caption">
            <span className="font-mono-num text-[var(--text-secondary)]">
              {formatNumberTr(resolved.value)} / {formatNumberTr(resolved.target)}
              {habit.unit ? ` ${habit.unit}` : ''} · %
              {Math.round(Math.max(0, Math.min(1, resolved.progressRatio)) * 100)}
            </span>

            <div className="flex items-center gap-2">
              {isExceeded ? (
                <span className="inline-flex items-center gap-1 font-semibold text-[var(--status-danger)]">
                  <AlertTriangle className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                  Limit aşıldı
                </span>
              ) : resolved.extra > 0 ? (
                <span className="rounded-[var(--radius-pill)] bg-[var(--accent-primary)] px-2 py-0.5 font-mono-num font-semibold text-[var(--on-accent-primary)]">
                  +{formatNumberTr(resolved.extra)} ekstra
                </span>
              ) : resolved.biriken > 0 ? (
                <span className="inline-flex items-center gap-1.5 rounded-[var(--radius-pill)] bg-[var(--accent-streak-soft)] px-2 py-0.5 font-mono-num font-semibold text-[var(--accent-streak-ink)]">
                  <span>Biriken: {formatNumberTr(resolved.biriken)}</span>
                  {resolved.birikenStale && onResetBiriken && (
                    <button
                      type="button"
                      onClick={() => onResetBiriken(habit.id)}
                      className="underline cursor-pointer"
                    >
                      Sıfırla
                    </button>
                  )}
                </span>
              ) : null}

              {habit.direction === 'at_least' && resolved.value < resolved.target && (
                <button
                  type="button"
                  onClick={() => onLog(habit.id, resolved.target)}
                  className="pressable inline-flex min-h-[var(--control-h)] items-center gap-1 rounded-[var(--radius-pill)] border border-[var(--border-control)] bg-[var(--surface-subtle)] px-2.5 py-1 type-caption font-semibold text-[var(--text-primary)] hover:border-[var(--brand-text)] cursor-pointer"
                >
                  <Check className="h-3 w-3" strokeWidth={2.25} aria-hidden="true" />
                  <span>Tamamla ({formatNumberTr(resolved.target)})</span>
                </button>
              )}

              {habit.direction === 'at_most' && !resolved.hasEntry && (
                <button
                  type="button"
                  onClick={() => onLog(habit.id, 0)}
                  className="pressable inline-flex min-h-[var(--control-h)] items-center gap-1 rounded-[var(--radius-pill)] border border-[var(--border-control)] bg-[var(--surface-subtle)] px-2.5 py-1 type-caption font-semibold text-[var(--text-primary)] hover:border-[var(--brand-text)] cursor-pointer"
                >
                  <Check className="h-3 w-3" strokeWidth={2.25} aria-hidden="true" />
                  <span>Bugün temiz (0)</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </SurfaceCard>
  );
}
