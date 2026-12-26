import type { Checkin, Habit } from '../schemas/habit';
import { formatNumberTr } from './date';
import {
  type EffectiveHabitSettings,
  type HabitDayStatus,
  type ResolvedHabitState,
  checkinFor,
  evaluateHabitTimeline,
  isHabitDoneValue,
  settingsAt,
} from './progression';

export {
  checkinFor,
  isHabitDoneValue,
  settingsAt,
  type EffectiveHabitSettings,
  type HabitDayStatus,
  type ResolvedHabitState,
};

export function isActiveOn(habit: Habit, day: string): boolean {
  const effectiveStart =
    habit.joinedDate && habit.joinedDate > habit.startDate ? habit.joinedDate : habit.startDate;
  if (day < effectiveStart) return false;
  const s = settingsAt(habit, day);
  return !s.paused && !s.archivedAt;
}

export function isPlannedOn(
  habit: Habit,
  day: string,
  checkins: readonly Checkin[],
  weekStart: 0 | 1 = 1,
): boolean {
  const st = stateFor(habit, day, checkins, weekStart);
  return st.planned;
}

export function stateFor(
  habit: Habit,
  day: string,
  checkins: readonly Checkin[],
  weekStart: 0 | 1 = 1,
): ResolvedHabitState {
  const timeline = evaluateHabitTimeline(habit, checkins, day, day, weekStart);
  const st = timeline.get(day);
  if (!st) {
    return {
      status: 'unplanned',
      value: 0,
      target: habit.tracking === 'check' ? 1 : habit.target,
      progressRatio: 0,
      isLimitExceeded: false,
      planned: false,
      hasEntry: false,
      biriken: 0,
      extra: 0,
      birikenStale: false,
      pausedDays: 0,
      dayIndex: null,
      durationDays: null,
      isFinished: false,
    };
  }
  return st;
}

export function describeHabitRuleTr(habit: Habit, day?: string): string {
  const s = day ? settingsAt(habit, day) : habit;
  const scheduleText =
    s.schedule.type === 'daily'
      ? 'Her gün'
      : s.schedule.type === 'weekly_quota'
        ? `Haftada ${s.schedule.timesPerWeek} gün`
        : `${s.schedule.days.length} seçili gün`;

  if (s.tracking === 'check') {
    return scheduleText;
  }

  const prog = s.progression;
  if (prog?.enabled) {
    const sign = prog.step >= 0 ? '+' : '';
    const cadence = prog.cadence === 'daily' ? 'gün' : 'hafta';
    const unitSuffix = s.unit ? ` ${s.unit}` : '';
    return `${scheduleText} · ${sign}${formatNumberTr(prog.step)}${unitSuffix}/${cadence}`;
  }

  const dirText = s.direction === 'at_most' ? 'En fazla' : 'En az';
  const unitSuffix = s.unit ? ` ${s.unit}` : '';
  return `${scheduleText} · ${dirText} ${formatNumberTr(s.target)}${unitSuffix}`;
}
