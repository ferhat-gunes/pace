import {
  AnimatedNumber,
  Button,
  CalendarHeatmap,
  ConfirmationDialog,
  EmptyState,
  IconButton,
  SheetModal,
  StatTile,
  SurfaceCard,
} from '@/components/ui';
import {
  addDays,
  describeHabitRuleTr,
  formatShortDateTr,
  habitStreak,
  localDateIso,
  periodStatistics,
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
  const habits = useHabitStore((s) => s.habits);
  const checkins = useHabitStore((s) => s.checkins);
  const weekStart = useHabitStore((s) => s.weekStart);
  const togglePause = useHabitStore((s) => s.togglePause);
  const archiveHabit = useHabitStore((s) => s.archiveHabit);
  const restoreHabit = useHabitStore((s) => s.restoreHabit);
  const deleteHabit = useHabitStore((s) => s.deleteHabit);
  const setCheckin = useHabitStore((s) => s.setCheckin);

  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const habit = habits.find((h) => h.id === habitId);
  const todayIso = localDateIso();

  const stats = useMemo(() => {
    if (!habit) return null;
    const streaks = habitStreak(habit, checkins, todayIso, weekStart);
    const period = periodStatistics([habit], checkins, 'month', todayIso, weekStart);
    return { streaks, period };
  }, [habit, checkins, todayIso, weekStart]);

  const last7Days = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDays(todayIso, -i)),
    [todayIso],
  );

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
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </IconButton>
          <div className="min-w-0">
            <h1 className="truncate text-[20px] font-bold text-[var(--text-primary)]">
              {habit.name}
            </h1>
            <p className="text-[12px] text-[var(--text-secondary)]">
              {describeHabitRuleTr(habit)}
              {habit.paused ? ' · Duraklatıldı' : ''}
              {habit.archivedAt ? ' · Arşivlendi' : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <Link to="/habits/$habitId/edit" params={{ habitId: habit.id }}>
            <IconButton label="Düzenle" className="pointer-events-none">
              <Pencil className="h-5 w-5" aria-hidden="true" />
            </IconButton>
          </Link>
          <IconButton label="Diğer işlemler" onClick={() => setMenuOpen(true)}>
            <MoreHorizontal className="h-5 w-5" aria-hidden="true" />
          </IconButton>
        </div>
      </div>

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
            return (
              <div key={day} className="flex items-center justify-between py-2.5">
                <span className="text-[13px] font-medium text-[var(--text-primary)]">
                  {day === todayIso ? 'Bugün' : formatShortDateTr(day)}
                </span>
                <Button
                  size="sm"
                  variant={done ? 'primary' : 'secondary'}
                  onClick={() =>
                    void setCheckin(
                      habit.id,
                      day,
                      done ? 0 : habit.tracking === 'check' ? 1 : habit.target,
                    )
                  }
                >
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{done ? 'Tamamlandı' : 'İşaretle'}</span>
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
              <Play className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Pause className="h-4 w-4" aria-hidden="true" />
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
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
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
              <Archive className="h-4 w-4" aria-hidden="true" />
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
            <Trash2 className="h-4 w-4" aria-hidden="true" />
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
