import { NumericStepper, SurfaceCard } from '@/components/ui';
import { describeHabitRuleTr, formatNumberTr, stateFor } from '@shared/domain';
import type { Checkin, Habit } from '@shared/schemas';
import { Link } from '@tanstack/react-router';
import { AlertTriangle, Users } from 'lucide-react';
import { m } from 'motion/react';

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
          <m.button
            type="button"
            whileTap={{ scale: 0.9 }}
            animate={{ scale: isDone ? [1, 1.08, 1] : 1 }}
            transition={{ type: 'spring', stiffness: 450, damping: 26 }}
            aria-label={isDone ? `${habit.name} tamamlandı, geri al` : `${habit.name} tamamla`}
            aria-pressed={isDone}
            onClick={() => onLog(habit.id, isDone ? 0 : 1)}
            className={`flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-[var(--radius-pill)] border cursor-pointer transition-colors ${
              isDone
                ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--on-accent-primary)]'
                : 'border-[var(--border-strong)] bg-[var(--surface-subtle)] text-[var(--text-muted)] hover:border-[var(--accent-primary)]'
            }`}
          >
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
              <m.path
                d="M5 13l4 4L19 7"
                initial={false}
                animate={{ pathLength: isDone ? 1 : 0, opacity: isDone ? 1 : 0.3 }}
                transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
              />
            </svg>
          </m.button>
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
            <m.div
              className={`h-full rounded-full ${
                isExceeded ? 'bg-[var(--status-danger)]' : 'bg-[var(--accent-primary)]'
              }`}
              initial={false}
              animate={{ width: `${Math.round(resolved.progressRatio * 100)}%` }}
              transition={{ type: 'spring', stiffness: 280, damping: 28 }}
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
