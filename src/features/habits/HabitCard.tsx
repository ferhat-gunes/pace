import { NumericStepper, SurfaceCard } from '@/components/ui';
import { describeHabitRuleTr, formatNumberTr, stateFor } from '@shared/domain';
import type { Checkin, Habit } from '@shared/schemas';
import { Link } from '@tanstack/react-router';
import { AlertTriangle, Users } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

interface HabitCardProps {
  habit: Habit;
  day: string;
  checkins: readonly Checkin[];
  weekStart: 0 | 1;
  onLog: (habitId: string, value: number) => void;
}

export function HabitCard({ habit, day, checkins, weekStart, onLog }: HabitCardProps) {
  const resolved = stateFor(habit, day, checkins, weekStart);
  const isDone = resolved.status === 'done';
  const isExceeded = resolved.status === 'over_limit';
  const ruleLabel = describeHabitRuleTr(habit, day);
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
      }, 460);
    } else {
      setJustCompleted(false);
    }
    onLog(habit.id, isDone ? 0 : 1);
  };

  return (
    <SurfaceCard
      padding="md"
      className={`hover-lift flex flex-col gap-3 transition-colors ${
        isExceeded
          ? 'border-[var(--status-danger)]'
          : isDone
            ? 'border-[var(--accent-primary)]/40'
            : ''
      }`}
    >
      <div className="flex items-center justify-between gap-3">
        <Link to="/habits/$habitId" params={{ habitId: habit.id }} className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h3 className="truncate text-[15px] font-semibold text-[var(--text-primary)]">
              {habit.name}
            </h3>
            {habit.groupId && (
              <span className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] bg-[var(--surface-subtle)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
                <Users className="h-3 w-3" aria-hidden="true" />
                Grup
              </span>
            )}
          </div>
          <p className="mt-0.5 text-[12px] text-[var(--text-secondary)]">{ruleLabel}</p>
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
                ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--on-accent-primary)]'
                : 'border-[var(--border-strong)] bg-[var(--surface-subtle)] text-[var(--text-muted)] hover:border-[var(--accent-primary)]'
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
              strokeWidth={2.5}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path
                d="M5 13l4 4L19 7"
                strokeDasharray={24}
                strokeDashoffset={isDone ? 0 : 24}
                style={{
                  opacity: isDone ? 1 : 0.3,
                  transition:
                    'stroke-dashoffset 220ms var(--ease-out), opacity 160ms var(--ease-out)',
                }}
              />
            </svg>
          </button>
        ) : (
          <NumericStepper
            label={habit.name}
            value={resolved.value}
            step={
              habit.target >= 1000 ? 250 : habit.target >= 100 ? 25 : habit.target >= 20 ? 5 : 1
            }
            unit={habit.unit}
            onChange={(next) => onLog(habit.id, next)}
          />
        )}
      </div>

      {habit.tracking === 'quantity' && (
        <div className="flex flex-col gap-1.5">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
            <div
              className={`h-full w-full origin-left rounded-full ${
                isExceeded
                  ? 'bg-[var(--status-danger)]'
                  : resolved.progressRatio >= 1
                    ? 'progress-shimmer bg-[var(--accent-primary)]'
                    : 'bg-[var(--accent-primary)]'
              }`}
              style={{
                transform: `scaleX(${Math.max(0, Math.min(1, resolved.progressRatio))})`,
                transition: 'transform 280ms var(--ease-spring-soft)',
              }}
            />
          </div>
          <div className="flex items-center justify-between text-[12px]">
            <span className="font-mono-num text-[var(--text-secondary)]">
              {formatNumberTr(resolved.value)} / {formatNumberTr(resolved.target)}
              {habit.unit ? ` ${habit.unit}` : ''}
            </span>
            {isExceeded && (
              <span className="inline-flex items-center gap-1 font-semibold text-[var(--status-danger)]">
                <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                Limit aşıldı
              </span>
            )}
          </div>
        </div>
      )}
    </SurfaceCard>
  );
}
