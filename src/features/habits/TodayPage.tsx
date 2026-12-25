import {
  AnimatedNumber,
  Button,
  EmptyState,
  FilterChip,
  InlineBanner,
  ProgressRing,
  SkeletonLoader,
  SurfaceCard,
} from '@/components/ui';
import {
  dailyCompletion,
  daysSinceLastCheckin,
  formatDayNumberTr,
  formatLongDateTr,
  formatShortDayTr,
  isPlannedOn,
  localDateIso,
  overallCurrentStreak,
  stateFor,
  weekDaysIso,
} from '@shared/domain';
import { Link, useNavigate } from '@tanstack/react-router';
import { CalendarCheck2, Flame, Plus } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { HabitCard } from './HabitCard';
import { useHabitStore } from './store';

type TodayFilter = 'all' | 'todo' | 'done';

export function TodayPage() {
  const navigate = useNavigate();
  const hydrated = useHabitStore((s) => s.hydrated);
  const onboardingCompleted = useHabitStore((s) => s.onboardingCompleted);
  const habits = useHabitStore((s) => s.habits);
  const checkins = useHabitStore((s) => s.checkins);
  const selectedDate = useHabitStore((s) => s.selectedDate);
  const setSelectedDate = useHabitStore((s) => s.setSelectedDate);
  const weekStart = useHabitStore((s) => s.weekStart);
  const setCheckin = useHabitStore((s) => s.setCheckin);
  const storageError = useHabitStore((s) => s.storageError);
  const syncConflict = useHabitStore((s) => s.syncConflict);
  const resolveConflictKeepLocal = useHabitStore((s) => s.resolveConflictKeepLocal);
  const resolveConflictUseServer = useHabitStore((s) => s.resolveConflictUseServer);
  const pendingMigrationCount = useHabitStore((s) => s.pendingMigrationCount);
  const migrateGuestToCloud = useHabitStore((s) => s.migrateGuestToCloud);
  const dismissMigrationBanner = useHabitStore((s) => s.dismissMigrationBanner);

  const [filter, setFilter] = useState<TodayFilter>('all');
  const todayIso = localDateIso();

  useEffect(() => {
    if (hydrated && !onboardingCompleted && habits.length === 0) {
      void navigate({ to: '/onboarding', replace: true });
    }
  }, [hydrated, onboardingCompleted, habits.length, navigate]);

  const weekDays = useMemo(() => weekDaysIso(selectedDate, weekStart), [selectedDate, weekStart]);
  const selectedDayIndex = weekDays.indexOf(selectedDate);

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

  const gapDays = useMemo(() => daysSinceLastCheckin(checkins, todayIso), [checkins, todayIso]);
  const showComeback = gapDays !== null && gapDays >= 4 && summary.completed === 0;

  if (!hydrated) {
    return <SkeletonLoader count={4} />;
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h1 className="text-[24px] font-bold tracking-tight text-[var(--text-primary)]">
          {selectedDate === todayIso ? 'Bugün' : 'Günlük Görünüm'}
        </h1>
        <p className="text-[13px] text-[var(--text-secondary)]">{formatLongDateTr(selectedDate)}</p>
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
            <div className="flex gap-2">
              <Button size="sm" onClick={() => void migrateGuestToCloud()}>
                Hesabıma Aktar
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
            <span className="text-[15px] font-semibold text-[var(--text-primary)]">
              Bugünkü İlerleme
            </span>
            <span className="font-mono-num text-[13px] text-[var(--text-secondary)]">
              <AnimatedNumber value={summary.completed} /> / {summary.planned} tamamlandı
            </span>
            <div className="mt-1 inline-flex w-fit items-center gap-1.5 rounded-[var(--radius-pill)] bg-[var(--accent-streak-soft)] px-2.5 py-1 text-[12px] font-semibold text-[var(--accent-streak-ink)]">
              <Flame
                className={`h-3.5 w-3.5 ${streak > 0 ? 'flame-alive' : ''}`}
                aria-hidden="true"
              />
              <AnimatedNumber value={streak} suffix=" gün seri" className="font-mono-num" />
            </div>
          </div>
        </div>
      </SurfaceCard>

      {/* 7 Günlük Tarih Şeridi */}
      <fieldset
        aria-label="Haftalık tarih seçimi"
        className="relative m-0 grid grid-cols-7 gap-1.5 border-0 p-0"
      >
        {selectedDayIndex !== -1 && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 rounded-[var(--radius-md)] border border-[var(--accent-primary)] bg-[var(--accent-primary-soft)]"
            style={{
              width: 'calc((100% - 36px) / 7)',
              transform: `translateX(calc(${selectedDayIndex} * (100% + 6px)))`,
              transition: 'transform 240ms var(--ease-spring-soft)',
              willChange: 'transform',
            }}
          />
        )}
        {weekDays.map((day) => {
          const isSelected = day === selectedDate;
          const isToday = day === todayIso;
          const dayStats = dailyCompletion(habits, checkins, day, weekStart);
          const allDone = dayStats.planned > 0 && dayStats.completed >= dayStats.planned;

          return (
            <button
              key={day}
              type="button"
              onClick={() => setSelectedDate(day)}
              aria-pressed={isSelected}
              className={`relative z-10 flex min-h-[58px] flex-col items-center justify-center gap-1 rounded-[var(--radius-md)] border cursor-pointer transition-colors duration-150 ${
                isSelected
                  ? 'border-transparent text-[var(--accent-primary)]'
                  : 'border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
              }`}
            >
              <span className="text-[11px] font-medium uppercase">{formatShortDayTr(day)}</span>
              <span
                className={`font-mono-num text-[14px] font-semibold ${
                  isToday && !isSelected ? 'text-[var(--accent-primary)]' : ''
                }`}
              >
                {formatDayNumberTr(day)}
              </span>
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  allDone ? 'bg-[var(--accent-primary)]' : 'bg-transparent'
                }`}
                aria-hidden="true"
              />
            </button>
          );
        })}
      </fieldset>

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
            />
          ))}
        </div>
      )}
    </div>
  );
}
