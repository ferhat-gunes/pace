import {
  AnimatedNumber,
  Button,
  CalendarHeatmap,
  EmptyState,
  SegmentedControl,
  SkeletonLoader,
  StatTile,
  SurfaceCard,
  TrendAreaChart,
} from '@/components/ui';
import { useHabitStore } from '@/features/habits/store';
import { localDateIso, periodStatistics } from '@shared/domain';
import { Link } from '@tanstack/react-router';
import { BarChart3 } from 'lucide-react';
import { useMemo, useState } from 'react';

type StatsPeriod = 'week' | 'month' | 'year';

export function ProgressPage() {
  const hydrated = useHabitStore((s) => s.hydrated);
  const habits = useHabitStore((s) => s.habits);
  const checkins = useHabitStore((s) => s.checkins);
  const weekStart = useHabitStore((s) => s.weekStart);

  const [period, setPeriod] = useState<StatsPeriod>('month');
  const todayIso = localDateIso();

  const stats = useMemo(
    () => periodStatistics(habits, checkins, period, todayIso, weekStart),
    [habits, checkins, period, todayIso, weekStart],
  );

  if (!hydrated) {
    return <SkeletonLoader count={4} />;
  }

  if (habits.length === 0) {
    return (
      <div className="flex flex-col gap-5">
        <h1 className="text-[24px] font-bold tracking-tight text-[var(--text-primary)]">
          İlerleme
        </h1>
        <EmptyState
          icon={<BarChart3 className="h-6 w-6" aria-hidden="true" />}
          title="Henüz istatistik yok"
          description="İstatistiklerin oluşması için ilk alışkanlığını işaretlemeye başla."
          action={
            <Link to="/">
              <Button>Bugün'e Git</Button>
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[24px] font-bold tracking-tight text-[var(--text-primary)]">
          İlerleme
        </h1>

        <SegmentedControl
          ariaLabel="İstatistik dönemi"
          value={period}
          onChange={setPeriod}
          options={[
            { value: 'week', label: 'Hafta' },
            { value: 'month', label: 'Ay' },
            { value: 'year', label: 'Yıl' },
          ]}
        />
      </div>

      <div className="grid grid-cols-3 gap-3">
        <StatTile
          label="Tamamlanma"
          value={<AnimatedNumber value={stats.completionRate} prefix="%" />}
          accent="primary"
        />
        <StatTile
          label="En Uzun Seri"
          value={<AnimatedNumber value={stats.bestStreak} suffix="g" />}
          accent="streak"
        />
        <StatTile label="Check-in" value={<AnimatedNumber value={stats.totalCheckins} />} />
      </div>

      <SurfaceCard padding="lg" className="flex flex-col gap-3">
        <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">Tamamlanma Trendi</h2>
        <TrendAreaChart points={stats.trendPoints} />
      </SurfaceCard>

      <SurfaceCard padding="lg" className="flex flex-col gap-3">
        <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">Takvim Yoğunluğu</h2>
        <CalendarHeatmap days={stats.heatmapDays} />
      </SurfaceCard>

      <SurfaceCard padding="lg" className="flex flex-col gap-3">
        <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
          Alışkanlık Kırılımı
        </h2>
        <div className="stagger-list flex flex-col gap-3">
          {stats.habitBreakdown.map((item) => (
            <Link
              key={item.habitId}
              to="/habits/$habitId"
              params={{ habitId: item.habitId }}
              className="flex flex-col gap-1.5 rounded-[var(--radius-md)] p-2 transition-colors hover:bg-[var(--surface-subtle)]"
            >
              <div className="flex items-center justify-between text-[13px]">
                <span className="font-semibold text-[var(--text-primary)]">{item.name}</span>
                <span className="font-mono-num text-[var(--text-secondary)]">
                  %{item.rate} · {item.currentStreak}g seri
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                <div
                  className="h-full w-full origin-left rounded-full bg-[var(--accent-primary)] transition-transform duration-300"
                  style={{
                    transform: `scaleX(${Math.max(0, Math.min(1, item.rate / 100))})`,
                    transitionTimingFunction: 'var(--ease-out)',
                  }}
                />
              </div>
            </Link>
          ))}
        </div>
      </SurfaceCard>
    </div>
  );
}
