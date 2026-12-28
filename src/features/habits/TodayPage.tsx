import {
  AnimatedNumber,
  Button,
  EmptyState,
  FilterChip,
  IconButton,
  InlineBanner,
  ProgressRing,
  SkeletonLoader,
  SurfaceCard,
} from '@/components/ui';
import { useAuthStore } from '@/features/auth/authStore';
import {
  addDays,
  dailyCompletion,
  daysSinceLastCheckin,
  formatDayNumberTr,
  formatLongDateTr,
  formatShortDateTr,
  formatShortDayTr,
  isPlannedOn,
  localDateIso,
  overallCurrentStreak,
  resolveProgressiveSummary,
  stateFor,
  weekDaysIso,
} from '@shared/domain';
import { Link, useNavigate } from '@tanstack/react-router';
import {
  CalendarCheck2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Flame,
  Play,
  Plus,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { HabitCard } from './HabitCard';
import { useHabitStore } from './store';

type TodayFilter = 'all' | 'todo' | 'done';

export function TodayPage() {
  const navigate = useNavigate();
  const hydrated = useHabitStore((s) => s.hydrated);
  const authInitialized = useAuthStore((s) => s.initialized);
  const authUser = useAuthStore((s) => s.user);
  const syncState = useHabitStore((s) => s.syncState);
  const onboardingCompleted = useHabitStore((s) => s.onboardingCompleted);
  const habits = useHabitStore((s) => s.habits);
  const checkins = useHabitStore((s) => s.checkins);
  const selectedDate = useHabitStore((s) => s.selectedDate);
  const setSelectedDate = useHabitStore((s) => s.setSelectedDate);
  const weekStart = useHabitStore((s) => s.weekStart);
  const setCheckin = useHabitStore((s) => s.setCheckin);
  const resetBiriken = useHabitStore((s) => s.resetBiriken);
  const togglePause = useHabitStore((s) => s.togglePause);
  const storageError = useHabitStore((s) => s.storageError);
  const syncConflict = useHabitStore((s) => s.syncConflict);
  const resolveConflictKeepLocal = useHabitStore((s) => s.resolveConflictKeepLocal);
  const resolveConflictUseServer = useHabitStore((s) => s.resolveConflictUseServer);
  const pendingMigrationCount = useHabitStore((s) => s.pendingMigrationCount);
  const migrateGuestToCloud = useHabitStore((s) => s.migrateGuestToCloud);
  const dismissMigrationBanner = useHabitStore((s) => s.dismissMigrationBanner);

  const [filter, setFilter] = useState<TodayFilter>('all');
  const [showInactive, setShowInactive] = useState(false);
  const todayIso = localDateIso();

  useEffect(() => {
    if (
      hydrated &&
      authInitialized &&
      !authUser &&
      syncState !== 'syncing' &&
      !onboardingCompleted &&
      habits.length === 0
    ) {
      void navigate({ to: '/onboarding', replace: true });
    }
  }, [
    hydrated,
    authInitialized,
    authUser,
    syncState,
    onboardingCompleted,
    habits.length,
    navigate,
  ]);

  const weekDays = useMemo(() => weekDaysIso(selectedDate, weekStart), [selectedDate, weekStart]);
  const selectedDayIndex = weekDays.indexOf(selectedDate);

  const weekDayCompletions = useMemo(() => {
    const map = new Map<string, ReturnType<typeof dailyCompletion>>();
    for (const d of weekDays) {
      map.set(d, dailyCompletion(habits, checkins, d, weekStart));
    }
    return map;
  }, [weekDays, habits, checkins, weekStart]);

  const plannedForDay = useMemo(
    () => habits.filter((h) => isPlannedOn(h, selectedDate, checkins, weekStart)),
    [habits, selectedDate, checkins, weekStart],
  );

  const filteredHabits = useMemo(() => {
    if (filter === 'all') return plannedForDay;
    return plannedForDay.filter((h) => {
      const done = stateFor(h, selectedDate, checkins, weekStart).status === 'done';
      return filter === 'done' ? done : !done;
    });
  }, [plannedForDay, filter, selectedDate, checkins, weekStart]);

  const summary = useMemo(
    () => dailyCompletion(habits, checkins, selectedDate, weekStart),
    [habits, checkins, selectedDate, weekStart],
  );

  const streak = useMemo(
    () => overallCurrentStreak(habits, checkins, todayIso, weekStart),
    [habits, checkins, todayIso, weekStart],
  );

  const inactiveHabits = useMemo(
    () =>
      habits
        .filter((h) => !h.archivedAt)
        .map((h) => ({
          habit: h,
          isFinished: resolveProgressiveSummary(h, checkins, selectedDate, weekStart).isFinished,
        }))
        .filter((item) => item.habit.paused || item.isFinished),
    [habits, checkins, selectedDate, weekStart],
  );

  const gapDays = useMemo(
    () => daysSinceLastCheckin(checkins, todayIso, habits),
    [checkins, todayIso, habits],
  );
  const showComeback = gapDays !== null && gapDays >= 4 && summary.completed === 0;

  if (!hydrated) {
    return <SkeletonLoader count={4} />;
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h1 className="type-title font-bold tracking-tight text-[var(--text-primary)]">
          {selectedDate === todayIso ? 'Bugün' : 'Günlük Görünüm'}
        </h1>
        <p className="type-body text-[var(--text-secondary)]">{formatLongDateTr(selectedDate)}</p>
      </div>

      {storageError ? (
        <InlineBanner tone="danger" role="alert">
          {storageError}
        </InlineBanner>
      ) : syncConflict ? (
        <InlineBanner
          tone="warning"
          role="alert"
          action={
            <div className="flex gap-2">
              <Button size="sm" onClick={() => void resolveConflictKeepLocal()}>
                Cihazdakini Koru
              </Button>
              <Button size="sm" variant="secondary" onClick={() => void resolveConflictUseServer()}>
                Sunucudakini Al
              </Button>
            </div>
          }
        >
          <strong>{syncConflict.habitName}</strong> ({syncConflict.day}) başka bir cihazda
          güncellendi.
        </InlineBanner>
      ) : pendingMigrationCount > 0 ? (
        <InlineBanner
          tone="info"
          action={
            <div className="flex flex-wrap gap-2">
              <Button size="sm" onClick={() => void migrateGuestToCloud(false)}>
                Tümünü Aktar
              </Button>
              <Button size="sm" variant="secondary" onClick={() => void migrateGuestToCloud(true)}>
                Aynı Adları Atla
              </Button>
              <Button size="sm" variant="ghost" onClick={dismissMigrationBanner}>
                Cihazda Tut
              </Button>
            </div>
          }
        >
          Cihazındaki <strong>{pendingMigrationCount}</strong> yerel alışkanlığı hesabına aktarmak
          ister misin?
        </InlineBanner>
      ) : showComeback ? (
        <InlineBanner tone="info">
          <strong>Tekrar hoş geldin.</strong> {gapDays} günlük aradan sonra bugünden küçük bir
          adımla devam edebilirsin.
        </InlineBanner>
      ) : null}

      {/* Günlük Özet Kartı */}
      <SurfaceCard padding="lg" className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <ProgressRing percent={summary.percent} />
          <div className="flex flex-col gap-1">
            <span className="type-body font-semibold text-[var(--text-primary)]">
              {selectedDate === todayIso
                ? 'Bugünkü İlerleme'
                : `${formatShortDateTr(selectedDate)} İlerlemesi`}
            </span>
            <span className="font-mono-num type-label text-[var(--text-secondary)]">
              <AnimatedNumber value={summary.completed} /> / {summary.planned} tamamlandı
            </span>
            <div className="mt-1 inline-flex w-fit items-center gap-1.5 rounded-[var(--radius-pill)] bg-[var(--accent-streak-soft)] px-2.5 py-1 type-caption font-semibold text-[var(--accent-streak-ink)]">
              <Flame
                className={`h-3.5 w-3.5 ${streak > 0 ? 'flame-alive' : ''}`}
                aria-hidden="true"
              />
              <AnimatedNumber value={streak} suffix=" gün seri" className="font-mono-num" />
            </div>
          </div>
        </div>
      </SurfaceCard>

      {/* 7 Günlük Tarih Şeridi + Hafta Gezintisi */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            <IconButton
              label="Önceki hafta"
              onClick={() => setSelectedDate(addDays(selectedDate, -7))}
            >
              <ChevronLeft className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            </IconButton>
            <IconButton
              label="Sonraki hafta"
              onClick={() => setSelectedDate(addDays(selectedDate, 7))}
            >
              <ChevronRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            </IconButton>
          </div>
          {selectedDate !== todayIso && (
            <Button size="sm" variant="ghost" onClick={() => setSelectedDate(todayIso)}>
              Bugüne dön
            </Button>
          )}
        </div>

        <fieldset
          aria-label="Haftalık tarih seçimi"
          className="relative m-0 grid grid-cols-7 gap-1.5 border-0 p-0"
        >
          {selectedDayIndex !== -1 && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-0 rounded-[var(--radius-md)] border border-[var(--accent-primary)] bg-[var(--accent-primary)]"
              style={{
                width: 'calc((100% - 36px) / 7)',
                transform: `translateX(calc(${selectedDayIndex} * (100% + 6px)))`,
                transition: 'transform 200ms var(--ease-out)',
              }}
            />
          )}
          {weekDays.map((day) => {
            const isSelected = day === selectedDate;
            const isToday = day === todayIso;
            const dayStats = weekDayCompletions.get(day);
            const allDone =
              Boolean(dayStats) &&
              (dayStats?.planned ?? 0) > 0 &&
              (dayStats?.completed ?? 0) >= (dayStats?.planned ?? 0);

            return (
              <button
                key={day}
                type="button"
                onClick={() => setSelectedDate(day)}
                aria-pressed={isSelected}
                className={`relative z-10 flex min-h-[58px] flex-col items-center justify-center gap-1 rounded-[var(--radius-md)] border cursor-pointer transition-colors duration-150 ${
                  isSelected
                    ? 'border-transparent text-[var(--on-accent-primary)] underline decoration-2 underline-offset-2'
                    : 'border-[var(--border-control)] bg-[var(--surface-card)] text-[var(--text-secondary)] hover:border-[var(--brand-text)]'
                }`}
              >
                <span className="type-caption font-medium uppercase">{formatShortDayTr(day)}</span>
                <span
                  className={`font-mono-num type-label font-semibold ${
                    isToday && !isSelected ? 'text-[var(--accent-ink)]' : ''
                  }`}
                >
                  {formatDayNumberTr(day)}
                </span>
                <span
                  className={`font-mono-num type-caption leading-none ${
                    allDone ? 'text-current' : 'text-transparent'
                  }`}
                  aria-hidden="true"
                >
                  {allDone ? '✓' : '·'}
                </span>
              </button>
            );
          })}
        </fieldset>
      </div>

      {/* Filtre Çipleri */}
      {plannedForDay.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          <FilterChip label="Tümü" selected={filter === 'all'} onClick={() => setFilter('all')} />
          <FilterChip
            label="Yapılacaklar"
            selected={filter === 'todo'}
            onClick={() => setFilter('todo')}
          />
          <FilterChip
            label="Tamamlananlar"
            selected={filter === 'done'}
            onClick={() => setFilter('done')}
          />
        </div>
      )}

      {/* Alışkanlık Listesi */}
      {plannedForDay.length === 0 ? (
        <EmptyState
          icon={<CalendarCheck2 className="h-6 w-6" aria-hidden="true" />}
          title="Bugün için planlı alışkanlığın yok."
          description="İlk alışkanlığını oluşturarak günlük düzenini kurmaya başlayabilirsin."
          action={
            <Link to="/habits/new">
              <Button>
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Yeni Alışkanlık Ekle</span>
              </Button>
            </Link>
          }
        />
      ) : filteredHabits.length === 0 ? (
        <EmptyState
          icon={<CalendarCheck2 className="h-6 w-6" aria-hidden="true" />}
          title="Bu filtrede alışkanlık yok."
          description="Diğer filtreleri seçerek bugünkü listeni görebilirsin."
          action={
            <Button variant="secondary" onClick={() => setFilter('all')}>
              Tümünü Göster
            </Button>
          }
        />
      ) : (
        <div className="stagger-list grid grid-cols-1 gap-3 md:grid-cols-2">
          {filteredHabits.map((habit) => (
            <HabitCard
              key={habit.id}
              habit={habit}
              day={selectedDate}
              checkins={checkins}
              weekStart={weekStart}
              onLog={(id, value) => void setCheckin(id, selectedDate, value)}
              onResetBiriken={(id) => {
                void resetBiriken(id);
                toast.success('Biriken sıfırlandı.');
              }}
            />
          ))}
        </div>
      )}

      {inactiveHabits.length > 0 && (
        <div className="border-t border-[var(--border-subtle)] pt-3">
          <button
            type="button"
            onClick={() => setShowInactive((v) => !v)}
            className="flex w-full items-center justify-between py-1 type-label font-semibold text-[var(--text-secondary)] cursor-pointer"
          >
            <span>Duraklatılanlar & Bitenler ({inactiveHabits.length})</span>
            <ChevronDown
              className={`h-4 w-4 transition-transform ${showInactive ? 'rotate-180' : ''}`}
              strokeWidth={1.75}
              aria-hidden="true"
            />
          </button>

          {showInactive && (
            <div className="mt-2.5 flex flex-col gap-2">
              {inactiveHabits.map(({ habit: h, isFinished: fin }) => {
                return (
                  <SurfaceCard
                    key={h.id}
                    padding="sm"
                    className="flex items-center justify-between gap-3"
                  >
                    <Link
                      to="/habits/$habitId"
                      params={{ habitId: h.id }}
                      className="min-w-0 flex-1"
                    >
                      <span className="truncate type-label font-semibold text-[var(--text-primary)]">
                        {h.name}
                      </span>
                      <p className="type-caption text-[var(--text-secondary)]">
                        {fin ? 'Süre tamamlandı' : 'Mola (Duraklatıldı)'}
                      </p>
                    </Link>
                    {h.paused ? (
                      <Button size="sm" variant="secondary" onClick={() => void togglePause(h.id)}>
                        <Play className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                        <span>Devam Et</span>
                      </Button>
                    ) : (
                      <Link to="/habits/$habitId" params={{ habitId: h.id }}>
                        <Button size="sm" variant="secondary">
                          Özeti Gör
                        </Button>
                      </Link>
                    )}
                  </SurfaceCard>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
