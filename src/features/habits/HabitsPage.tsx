import { Button, EmptyState, SegmentedControl, SurfaceCard, TextInput } from '@/components/ui';
import { describeHabitRuleTr, habitStreak, localDateIso } from '@shared/domain';
import { Link } from '@tanstack/react-router';
import { ChevronRight, ListChecks, Plus, RotateCcw, Search, Users } from 'lucide-react';
import { m } from 'motion/react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { useHabitStore } from './store';

type HabitTab = 'active' | 'shared' | 'paused' | 'archived';

const TAB_OPTIONS = [
  { value: 'active' as const, label: 'Aktif' },
  { value: 'shared' as const, label: 'Ortak' },
  { value: 'paused' as const, label: 'Duraklatılan' },
  { value: 'archived' as const, label: 'Arşiv' },
];

export function HabitsPage() {
  const habits = useHabitStore((s) => s.habits);
  const checkins = useHabitStore((s) => s.checkins);
  const weekStart = useHabitStore((s) => s.weekStart);
  const restoreHabit = useHabitStore((s) => s.restoreHabit);

  const [tab, setTab] = useState<HabitTab>('active');
  const [query, setQuery] = useState('');
  const todayIso = localDateIso();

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
        <Link to="/habits/new">
          <Button size="sm">
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Yeni</span>
          </Button>
        </Link>
      </div>

      <div className="relative">
        <Search
          className="pointer-events-none absolute left-3.5 top-[42px] h-4 w-4 text-[var(--text-muted)]"
          aria-hidden="true"
        />
        <TextInput
          label="Alışkanlık ara"
          placeholder="Örn. Kitap, Yürüyüş..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="pl-10"
        />
      </div>

      <SegmentedControl
        ariaLabel="Alışkanlık durumu"
        options={TAB_OPTIONS}
        value={tab}
        onChange={setTab}
        fullWidth
      />

      {filtered.length === 0 ? (
        <EmptyState
          icon={<ListChecks className="h-6 w-6" aria-hidden="true" />}
          title={
            tab === 'archived'
              ? 'Arşivlenmiş alışkanlığın yok.'
              : tab === 'paused'
                ? 'Duraklatılmış alışkanlığın yok.'
                : tab === 'shared'
                  ? 'Henüz ortak alışkanlığın yok.'
                  : 'Henüz alışkanlık eklemedin.'
          }
          description="Yeni bir alışkanlık ekleyerek günlük takibine başlayabilirsin."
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
      ) : (
        <div className="flex flex-col gap-3">
          {filtered.map((habit, idx) => {
            const streak = habitStreak(habit, checkins, todayIso, weekStart);
            return (
              <m.div
                key={habit.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.2,
                  delay: Math.min(idx, 5) * 0.035,
                  ease: [0.23, 1, 0.32, 1],
                }}
              >
                <SurfaceCard
                  padding="md"
                  className="hover-lift flex items-center justify-between gap-3"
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
                      <ChevronRight className="h-5 w-5" aria-hidden="true" />
                    </Link>
                  )}
                </SurfaceCard>
              </m.div>
            );
          })}
        </div>
      )}
    </div>
  );
}
