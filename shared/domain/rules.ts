import type { Checkin, Habit, HabitSchedule } from '../schemas/habit';
import { formatNumberTr, parseDateKey, weekDaysIso } from './date';

export type HabitDayStatus = 'done' | 'partial' | 'missed' | 'over_limit' | 'unplanned' | 'paused';

export interface ResolvedHabitState {
  status: HabitDayStatus;
  value: number;
  target: number;
  progressRatio: number;
  isLimitExceeded: boolean;
  planned: boolean;
}

export interface EffectiveHabitSettings {
  name: string;
  tracking: 'check' | 'quantity';
  direction: 'at_least' | 'at_most';
  unit: string;
  target: number;
  schedule: HabitSchedule;
  reminderTime: string | null;
  paused: boolean;
  archivedAt: string | null;
}

/**
 * Resolves the effective habit rules for a specific date using effective-dated habit_versions.
 * Ensures historical days remain unaffected when rules are updated from today forward.
 */
export function settingsAt(habit: Habit, day: string): EffectiveHabitSettings {
  const versions = [...(habit.versions ?? [])]
    .filter((v) => v.effectiveFrom <= day)
    .sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom));

  const latest = versions[versions.length - 1];
  if (!latest) {
    return {
      name: habit.name,
      tracking: habit.tracking,
      direction: habit.direction,
      unit: habit.unit,
      target: habit.target,
      schedule: habit.schedule,
      reminderTime: habit.reminderTime ?? null,
      paused: Boolean(habit.paused),
      archivedAt: habit.archivedAt ?? null,
    };
  }

  return {
    name: latest.settings.name,
    tracking: latest.settings.tracking,
    direction: latest.settings.direction,
    unit: latest.settings.unit,
    target: latest.settings.target,
    schedule: latest.settings.schedule,
    reminderTime: latest.settings.reminderTime ?? null,
    paused: Boolean(latest.settings.paused),
    archivedAt: latest.settings.archivedAt ?? null,
  };
}

export function isActiveOn(habit: Habit, day: string): boolean {
  if (day < habit.startDate) return false;
  const s = settingsAt(habit, day);
  return !s.paused && !s.archivedAt;
}

const checkinIndexCache = new WeakMap<readonly Checkin[], Map<string, Checkin>>();

function getCheckinIndex(checkins: readonly Checkin[]): Map<string, Checkin> {
  const cached = checkinIndexCache.get(checkins);
  if (cached) return cached;

  const index = new Map<string, Checkin>();
  for (const row of checkins) {
    const key = `${row.habitId}\0${row.habitDate}`;
    const existing = index.get(key);
    if (!existing || row.revision >= existing.revision) {
      index.set(key, row);
    }
  }
  checkinIndexCache.set(checkins, index);
  return index;
}

export function checkinFor(
  habitId: string,
  day: string,
  checkins: readonly Checkin[],
): Checkin | null {
  const latest = getCheckinIndex(checkins).get(`${habitId}\0${day}`);
  if (!latest || latest.deleted) return null;
  return latest;
}

export function isHabitDoneValue(
  settings: EffectiveHabitSettings,
  value: number,
  hasEntry: boolean,
): boolean {
  if (settings.tracking === 'check') {
    return value >= 1;
  }
  if (settings.direction === 'at_most') {
    return hasEntry && value <= settings.target;
  }
  return value >= settings.target;
}

export function isPlannedOn(
  habit: Habit,
  day: string,
  checkins: readonly Checkin[],
  weekStart: 0 | 1 = 1,
): boolean {
  if (!isActiveOn(habit, day)) return false;
  const s = settingsAt(habit, day);

  if (s.schedule.type === 'daily') return true;
  if (s.schedule.type === 'weekdays') {
    return s.schedule.days.includes(parseDateKey(day).getDay());
  }

  // weekly_quota: planned if quota is not yet met on prior days of the week, OR if already logged today
  const days = weekDaysIso(day, weekStart);
  const todayEntry = checkinFor(habit.id, day, checkins);
  if (todayEntry && todayEntry.value > 0) return true;

  let doneCount = 0;
  for (const d of days) {
    if (d === day || !isActiveOn(habit, d)) continue;
    const entry = checkinFor(habit.id, d, checkins);
    if (entry && isHabitDoneValue(settingsAt(habit, d), entry.value, true)) {
      doneCount++;
    }
  }
  return doneCount < s.schedule.timesPerWeek;
}

export function stateFor(
  habit: Habit,
  day: string,
  checkins: readonly Checkin[],
  weekStart: 0 | 1 = 1,
): ResolvedHabitState {
  const s = settingsAt(habit, day);
  const entry = checkinFor(habit.id, day, checkins);
  const value = entry ? entry.value : 0;
  const target = s.tracking === 'check' ? 1 : s.target;

  if (s.paused || s.archivedAt) {
    return {
      status: 'paused',
      value,
      target,
      progressRatio: 0,
      isLimitExceeded: false,
      planned: false,
    };
  }

  const planned = isPlannedOn(habit, day, checkins, weekStart);
  if (!planned && !entry) {
    return {
      status: 'unplanned',
      value: 0,
      target,
      progressRatio: 0,
      isLimitExceeded: false,
      planned: false,
    };
  }

  if (s.tracking === 'check') {
    const done = value >= 1;
    return {
      status: done ? 'done' : 'missed',
      value,
      target: 1,
      progressRatio: done ? 1 : 0,
      isLimitExceeded: false,
      planned,
    };
  }

  if (s.direction === 'at_most') {
    const exceeded = value > target;
    const ratio = target > 0 ? Math.min(1, value / target) : 0;
    const status: HabitDayStatus = exceeded ? 'over_limit' : entry ? 'done' : 'missed';
    return {
      status,
      value,
      target,
      progressRatio: ratio,
      isLimitExceeded: exceeded,
      planned,
    };
  }

  const ratio = target > 0 ? Math.min(1, value / target) : 0;
  const status: HabitDayStatus = value >= target ? 'done' : value > 0 ? 'partial' : 'missed';
  return {
    status,
    value,
    target,
    progressRatio: ratio,
    isLimitExceeded: false,
    planned,
  };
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

  const dirText = s.direction === 'at_most' ? 'En fazla' : 'En az';
  const unitSuffix = s.unit ? ` ${s.unit}` : '';
  return `${scheduleText} · ${dirText} ${formatNumberTr(s.target)}${unitSuffix}`;
}
