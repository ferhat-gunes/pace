import {
  AnimatedNumber,
  Button,
  CalendarHeatmap,
  ConfirmationDialog,
  EmptyState,
  IconButton,
  SheetModal,
  SkeletonLoader,
  StatTile,
  SurfaceCard,
  iconButtonClasses,
} from '@/components/ui';
import {
  addDays,
  describeHabitRuleTr,
  formatNumberTr,
  formatShortDateTr,
  habitStreak,
  localDateIso,
  periodStatistics,
  resolveProgressiveSummary,
  stateFor,
} from '@shared/domain';
import { Link, useNavigate } from '@tanstack/react-router';
import {
  Archive,
  ArrowLeft,
  Check,
  MoreHorizontal,
  Pause,
  Pencil,
  Play,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { useHabitStore } from './store';

export function HabitDetailPage({ habitId }: { habitId: string }) {
  const navigate = useNavigate();
  const hydrated = useHabitStore((s) => s.hydrated);
  const habits = useHabitStore((s) => s.habits);
  const checkins = useHabitStore((s) => s.checkins);
  const weekStart = useHabitStore((s) => s.weekStart);
  const togglePause = useHabitStore((s) => s.togglePause);
  const archiveHabit = useHabitStore((s) => s.archiveHabit);
  const restoreHabit = useHabitStore((s) => s.restoreHabit);
  const deleteHabit = useHabitStore((s) => s.deleteHabit);
  const updateHabitRules = useHabitStore((s) => s.updateHabitRules);
  const resetBiriken = useHabitStore((s) => s.resetBiriken);
  const setCheckin = useHabitStore((s) => s.setCheckin);
  const deleteCheckin = useHabitStore((s) => s.deleteCheckin);

  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const habit = habits.find((h) => h.id === habitId);
  const todayIso = localDateIso();

  const stats = useMemo(() => {
    if (!habit) return null;
    const streaks = habitStreak(habit, checkins, todayIso, weekStart);
    const period = periodStatistics([habit], checkins, 'month', todayIso, weekStart);
    const prog = resolveProgressiveSummary(habit, checkins, todayIso, weekStart);
    return { streaks, period, prog };
  }, [habit, checkins, todayIso, weekStart]);

  const last7Days = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDays(todayIso, -i)),
    [todayIso],
  );

  if (!hydrated) {
    return <SkeletonLoader count={4} />;
  }

  if (!habit || !stats) {
    return (
      <EmptyState
        icon={<ArrowLeft className="h-6 w-6" aria-hidden="true" />}
        title="Alışkanlık bulunamadı"
        description="Bu alışkanlık silinmiş veya taşınmış olabilir."
        action={
          <Link to="/habits">
            <Button>Alışkanlıklara Dön</Button>
          </Link>
        }
      />
    );
  }

  const handleDelete = async () => {
    await deleteHabit(habit.id);
    toast.success('Alışkanlık kalıcı olarak silindi.');
    void navigate({ to: '/habits' });
  };

  return (
    <div className="mx-auto flex max-w-[680px] flex-col gap-5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <IconButton
            label="Geri dön"
            onClick={() =>
              window.history.length > 1 ? window.history.back() : void navigate({ to: '/habits' })
            }
          >
            <ArrowLeft className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
          </IconButton>
          <div className="min-w-0">
            <h1 className="truncate text-[20px] font-bold text-[var(--text-primary)]">
              {habit.name}
            </h1>
            <p className="text-[12px] text-[var(--text-secondary)]">
              {describeHabitRuleTr(habit, todayIso)}
              {stats.prog.pausedDays > 0 ? ` · ${stats.prog.pausedDays} gün mola` : ''}
              {habit.paused ? ' · Duraklatıldı' : ''}
              {habit.archivedAt ? ' · Arşivlendi' : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <Link
            to="/habits/$habitId/edit"
            params={{ habitId: habit.id }}
            aria-label="Düzenle"
            className={iconButtonClasses('ghost')}
          >
            <Pencil className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
          </Link>
          <IconButton label="Diğer işlemler" onClick={() => setMenuOpen(true)}>
            <MoreHorizontal className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
          </IconButton>
        </div>
      </div>

      {stats.prog.isFinished && (
        <SurfaceCard padding="lg" className="flex flex-col gap-3 border-[var(--accent-primary)]/40">
          <div className="flex flex-col gap-1">
            <h2 className="text-[16px] font-bold text-[var(--text-primary)]">
              Hedef Süresi Tamamlandı!
            </h2>
            <p className="text-[13px] text-[var(--text-secondary)]">
              {stats.prog.completedChallengeDays}/{stats.prog.durationDays} gün tamamlandı ·{' '}
              {stats.prog.pausedDays} gün mola · +{formatNumberTr(stats.prog.totalExtraUnits)}{' '}
              ekstra
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              onClick={async () => {
                await updateHabitRules(habit.id, {
                  target: stats.prog.dayTarget,
                  progression: null,
                });
                toast.success('Son hedefte sabit devam ediliyor.');
              }}
            >
              Sabit Devam Et ({formatNumberTr(stats.prog.dayTarget)})
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={async () => {
                await updateHabitRules(habit.id, { startDate: todayIso });
                toast.success('Yeni tur bugünden başlatıldı.');
              }}
            >
              Yeni Tur Başlat
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={async () => {
                await archiveHabit(habit.id);
                toast.success('Alışkanlık arşivlendi.');
              }}
            >
              Arşivle
            </Button>
          </div>
        </SurfaceCard>
      )}

      {(stats.prog.birikenAfter > 0 || stats.prog.joinedLateDays > 0) && (
        <SurfaceCard padding="md" className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-col gap-0.5">
            {stats.prog.birikenAfter > 0 && (
              <span className="text-[13px] font-semibold text-[var(--accent-streak-ink)]">
                Biriken: {formatNumberTr(stats.prog.birikenAfter)}
                {habit.unit ? ` ${habit.unit}` : ''}
              </span>
            )}
            {stats.prog.joinedLateDays > 0 && (
              <span className="text-[12px] text-[var(--text-secondary)]">
                Gruba {stats.prog.joinedLateDays + 1}. günde katıldın
              </span>
            )}
          </div>
          {stats.prog.birikenAfter > 0 && (
            <Button
              size="sm"
              variant="secondary"
              onClick={async () => {
                await resetBiriken(habit.id);
                toast.success('Biriken sıfırlandı.');
              }}
            >
              Birikeni Sıfırla
            </Button>
          )}
        </SurfaceCard>
      )}

      <div className="grid grid-cols-3 gap-3">
        <StatTile
          label="Mevcut Seri"
          value={<AnimatedNumber value={stats.streaks.current} suffix="g" />}
          accent="streak"
        />
        <StatTile
          label="En Uzun Seri"
          value={<AnimatedNumber value={stats.streaks.best} suffix="g" />}
        />
        <StatTile
          label="30 Günlük"
          value={<AnimatedNumber value={stats.period.completionRate} prefix="%" />}
          accent="primary"
        />
      </div>

      <SurfaceCard padding="lg" className="flex flex-col gap-3">
        <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
          Son 30 Günlük Tutarlılık
        </h2>
        <CalendarHeatmap days={stats.period.heatmapDays} />
      </SurfaceCard>

      <SurfaceCard padding="lg" className="flex flex-col gap-3">
        <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
          Son 7 Gün Hızlı Düzenleme
        </h2>
        <div className="flex flex-col divide-y divide-[var(--border-subtle)]">
          {last7Days.map((day) => {
            const st = stateFor(habit, day, checkins, weekStart);
            const done = st.status === 'done';
            const dayTargetValue =
              habit.tracking === 'check' ? 1 : habit.direction === 'at_most' ? 0 : st.target;
            return (
              <div key={day} className="flex items-center justify-between py-2.5">
                <div className="flex flex-col">
                  <span className="text-[13px] font-medium text-[var(--text-primary)]">
                    {day === todayIso ? 'Bugün' : formatShortDateTr(day)}
                  </span>
                  {habit.tracking === 'quantity' && (
                    <span className="font-mono-num text-[11px] text-[var(--text-secondary)]">
                      {formatNumberTr(st.value)} / {formatNumberTr(st.target)}
                      {habit.unit ? ` ${habit.unit}` : ''}
                    </span>
                  )}
                </div>
                <Button
                  size="sm"
                  variant={done ? 'primary' : 'secondary'}
                  onClick={() =>
                    done
                      ? void deleteCheckin(habit.id, day)
                      : void setCheckin(habit.id, day, dayTargetValue)
                  }
                >
                  <Check className="h-3.5 w-3.5" strokeWidth={2.25} aria-hidden="true" />
                  <span>
                    {done
                      ? 'Tamamlandı'
                      : habit.direction === 'at_most'
                        ? 'Temiz (0)'
                        : `İşaretle (${formatNumberTr(st.target)})`}
                  </span>
                </Button>
              </div>
            );
          })}
        </div>
      </SurfaceCard>

      <SheetModal
        open={menuOpen}
        onOpenChange={setMenuOpen}
        title="Alışkanlık İşlemleri"
        description={habit.name}
      >
        <div className="flex flex-col gap-2">
          <Button
            variant="secondary"
            className="justify-start"
            onClick={async () => {
              await togglePause(habit.id);
              setMenuOpen(false);
              toast.success(
                habit.paused ? 'Alışkanlık devam ettirildi.' : 'Alışkanlık duraklatıldı.',
              );
            }}
          >
            {habit.paused ? (
              <Play className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <Pause className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            )}
            <span>{habit.paused ? 'Devam Ettir' : 'Duraklat (Seriyi Koru)'}</span>
          </Button>

          {habit.archivedAt ? (
            <Button
              variant="secondary"
              className="justify-start"
              onClick={async () => {
                await restoreHabit(habit.id);
                setMenuOpen(false);
                toast.success('Alışkanlık arşivden çıkarıldı.');
              }}
            >
              <RotateCcw className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              <span>Arşivden Çıkar</span>
            </Button>
          ) : (
            <Button
              variant="secondary"
              className="justify-start"
              onClick={async () => {
                await archiveHabit(habit.id);
                setMenuOpen(false);
                toast.success('Alışkanlık arşivlendi.');
              }}
            >
              <Archive className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              <span>Arşivle</span>
            </Button>
          )}

          <Button
            variant="danger"
            className="justify-start"
            onClick={() => {
              setMenuOpen(false);
              setConfirmDeleteOpen(true);
            }}
          >
            <Trash2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            <span>Kalıcı Olarak Sil</span>
          </Button>
        </div>
      </SheetModal>

      <ConfirmationDialog
        open={confirmDeleteOpen}
        onOpenChange={setConfirmDeleteOpen}
        title="Alışkanlığı kalıcı sil?"
        description="Bu işlem geri alınamaz. Alışkanlığa ait tüm geçmiş kayıtlar da silinecektir."
        confirmLabel="Kalıcı Sil"
        destructive
        onConfirm={() => void handleDelete()}
      />
    </div>
  );
}
