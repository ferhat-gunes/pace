import { Button, EmptyState, SegmentedControl, SkeletonLoader, SurfaceCard } from '@/components/ui';
import {
  type HabitStreakSummary,
  describeHabitRuleTr,
  habitStreak,
  localDateIso,
} from '@shared/domain';
import { Link } from '@tanstack/react-router';
import { ChevronRight, ListChecks, Plus, RotateCcw, Search, Users } from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { useHabitStore } from './store';

type HabitTab = 'active' | 'shared' | 'paused' | 'archived';

const TAB_OPTIONS = [
  { value: 'active' as const, label: 'Aktif' },
  { value: 'shared' as const, label: 'Ortak' },
  { value: 'paused' as const, label: 'Mola' },
  { value: 'archived' as const, label: 'Arşiv' },
];

export function HabitsPage() {
  const hydrated = useHabitStore((s) => s.hydrated);
  const habits = useHabitStore((s) => s.habits);
  const checkins = useHabitStore((s) => s.checkins);
  const weekStart = useHabitStore((s) => s.weekStart);
  const restoreHabit = useHabitStore((s) => s.restoreHabit);

  const [tab, setTab] = useState<HabitTab>('active');
  const [query, setQuery] = useState('');
  const todayIso = localDateIso();

  const streakByHabit = useMemo(() => {
    const map = new Map<string, HabitStreakSummary>();
    for (const h of habits) {
      map.set(h.id, habitStreak(h, checkins, todayIso, weekStart));
    }
    return map;
  }, [habits, checkins, todayIso, weekStart]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return habits.filter((h) => {
      if (q && !h.name.toLowerCase().includes(q)) return false;
      if (tab === 'archived') return Boolean(h.archivedAt);
      if (h.archivedAt) return false;
      if (tab === 'paused') return Boolean(h.paused);
      if (tab === 'shared') return Boolean(h.groupId) && !h.paused;
      return !h.paused;
    });
  }, [habits, tab, query]);

  if (!hydrated) {
    return <SkeletonLoader count={4} />;
  }

  const handleRestore = async (id: string, name: string) => {
    await restoreHabit(id);
    toast.success(`"${name}" geri yüklendi.`);
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-[24px] font-bold tracking-tight text-[var(--text-primary)]">
          Alışkanlıklar
        </h1>
        <Link to="/habits/new" className="hidden lg:inline-flex">
          <Button size="sm">
            <Plus className="h-4 w-4" strokeWidth={2.25} aria-hidden="true" />
            <span>Yeni Alışkanlık</span>
          </Button>
        </Link>
      </div>

      <div className="flex flex-col gap-1.5">
        <label
          htmlFor="habit-search-input"
          className="text-[13px] font-semibold text-[var(--text-primary)]"
        >
          Alışkanlık ara
        </label>
        <div className="relative flex items-center">
          <Search
            className="pointer-events-none absolute left-3.5 h-4 w-4 text-[var(--text-muted)]"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <input
            id="habit-search-input"
            type="text"
            placeholder="Örn. Kitap, Yürüyüş..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="h-[48px] w-full rounded-[var(--radius-md)] border border-[var(--border-control)] bg-[var(--surface-subtle)] pl-10 pr-3.5 text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors focus:border-[var(--accent-primary)]"
          />
        </div>
      </div>

      <SegmentedControl
        ariaLabel="Alışkanlık durumu"
        options={TAB_OPTIONS}
        value={tab}
        onChange={setTab}
        fullWidth
      />

      {filtered.length === 0 ? (
        query.trim().length > 0 ? (
          <EmptyState
            icon={<Search className="h-6 w-6" aria-hidden="true" />}
            title="Aramanla eşleşen alışkanlık yok."
            description="Farklı bir kelime deneyebilir veya aramayı temizleyebilirsin."
            action={
              <Button variant="secondary" onClick={() => setQuery('')}>
                Aramayı Temizle
              </Button>
            }
          />
        ) : (
          <EmptyState
            icon={<ListChecks className="h-6 w-6" aria-hidden="true" />}
            title={
              tab === 'archived'
                ? 'Arşivlenmiş alışkanlığın yok.'
                : tab === 'paused'
                  ? 'Molada alışkanlığın yok.'
                  : tab === 'shared'
                    ? 'Henüz ortak alışkanlığın yok.'
                    : 'Henüz alışkanlık eklemedin.'
            }
            description={
              tab === 'archived'
                ? 'Arşivlediğin alışkanlıklar burada durur; istediğinde geri yükleyebilirsin.'
                : tab === 'paused'
                  ? 'Mola verdiğin alışkanlıklar burada listelenir.'
                  : tab === 'shared'
                    ? 'Bir gruba bağladığın alışkanlıklar burada görünür.'
                    : 'Yeni bir alışkanlık ekleyerek günlük takibine başlayabilirsin.'
            }
            action={
              tab === 'active' ? (
                <Link to="/habits/new">
                  <Button>
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span>Yeni Alışkanlık Ekle</span>
                  </Button>
                </Link>
              ) : undefined
            }
          />
        )
      ) : (
        <div className="stagger-list flex flex-col gap-3">
          {filtered.map((habit) => {
            const streak = streakByHabit.get(habit.id) ?? { current: 0, best: 0 };
            return (
              <SurfaceCard
                key={habit.id}
                padding="md"
                className="group hover-lift flex items-center justify-between gap-3"
              >
                <Link
                  to="/habits/$habitId"
                  params={{ habitId: habit.id }}
                  className="min-w-0 flex-1"
                >
                  <div className="flex items-center gap-2">
                    <span className="truncate text-[15px] font-semibold text-[var(--text-primary)]">
                      {habit.name}
                    </span>
                    {habit.groupId && (
                      <Users
                        className="h-3.5 w-3.5 text-[var(--text-secondary)]"
                        aria-hidden="true"
                      />
                    )}
                  </div>
                  <p className="mt-0.5 text-[12px] text-[var(--text-secondary)]">
                    {describeHabitRuleTr(habit)} ·{' '}
                    <span className="font-mono-num">{streak.current} gün seri</span>
                  </p>
                </Link>

                {tab === 'archived' ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => void handleRestore(habit.id, habit.name)}
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Geri Yükle</span>
                  </Button>
                ) : (
                  <Link
                    to="/habits/$habitId"
                    params={{ habitId: habit.id }}
                    aria-label={`${habit.name} detayları`}
                    className="inline-flex h-[44px] w-[44px] items-center justify-center rounded-[var(--radius-pill)] text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)]"
                  >
                    <ChevronRight
                      className="h-5 w-5 transition-transform duration-150 group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </Link>
                )}
              </SurfaceCard>
            );
          })}
        </div>
      )}
    </div>
  );
}
