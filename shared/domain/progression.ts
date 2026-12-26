import type { Checkin, Habit, HabitProgression, HabitSchedule } from '../schemas/habit';
import { addDays, diffDays, localDateIso, parseDateKey, weekDaysIso, weekStartIso } from './date';

export function round2(value: number): number {
  return Math.round(value * 100) / 100;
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
  progression: HabitProgression | null;
  birikenEnabled: boolean;
  birikenCapMult: number;
}

export interface ProgressiveSummary {
  dayTarget: number;
  birikenBefore: number;
  birikenAfter: number;
  birikenDrained: number;
  extra: number;
  birikenStaleDays: number;
  birikenStale: boolean;
  elapsedActiveDays: number;
  pausedDays: number;
  durationDays: number | null;
  dayIndex: number | null;
  isFinished: boolean;
  joinedLateDays: number;
  totalExtraUnits: number;
  completedChallengeDays: number;
}

export type HabitDayStatus = 'done' | 'partial' | 'missed' | 'over_limit' | 'unplanned' | 'paused';

export interface ResolvedHabitState {
  status: HabitDayStatus;
  value: number;
  target: number;
  progressRatio: number;
  isLimitExceeded: boolean;
  planned: boolean;
  hasEntry: boolean;
  biriken: number;
  extra: number;
  birikenStale: boolean;
  pausedDays: number;
  dayIndex: number | null;
  durationDays: number | null;
  isFinished: boolean;
}

const sortedVersionsCache = new WeakMap<Habit, Habit['versions']>();

function getSortedVersions(habit: Habit): Habit['versions'] {
  if (!habit.versions || habit.versions.length === 0) return [];
  const cached = sortedVersionsCache.get(habit);
  if (cached && cached.length === habit.versions.length) return cached;
  const sorted = [...habit.versions].sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom));
  sortedVersionsCache.set(habit, sorted);
  return sorted;
}

/**
 * Resolves the effective habit rules for a specific date using effective-dated habit_versions.
 * Falls back to the earliest version when `day` precedes all recorded versions.
 */
export function settingsAt(habit: Habit, day: string): EffectiveHabitSettings {
  const sorted = getSortedVersions(habit);
  if (sorted.length === 0) {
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
      progression: habit.progression ?? null,
      birikenEnabled: Boolean(habit.birikenEnabled),
      birikenCapMult: habit.birikenCapMult ?? 2,
    };
  }

  let match = sorted[0];
  for (const v of sorted) {
    if (v.effectiveFrom <= day) {
      match = v;
    } else {
      break;
    }
  }

  if (!match) {
    throw new Error('Expected at least one version');
  }

  return {
    name: match.settings.name,
    tracking: match.settings.tracking,
    direction: match.settings.direction,
    unit: match.settings.unit,
    target: match.settings.target,
    schedule: match.settings.schedule,
    reminderTime: match.settings.reminderTime ?? null,
    paused: Boolean(match.settings.paused),
    archivedAt: match.settings.archivedAt ?? null,
    progression:
      match.settings.progression !== undefined
        ? match.settings.progression
        : (habit.progression ?? null),
    birikenEnabled:
      match.settings.birikenEnabled !== undefined
        ? match.settings.birikenEnabled
        : Boolean(habit.birikenEnabled),
    birikenCapMult: match.settings.birikenCapMult ?? habit.birikenCapMult ?? 2,
  };
}

const checkinIndexCache = new WeakMap<
  readonly Checkin[],
  { length: number; index: Map<string, Checkin> }
>();

function getCheckinIndex(checkins: readonly Checkin[]): Map<string, Checkin> {
  const cached = checkinIndexCache.get(checkins);
  if (cached && cached.length === checkins.length) return cached.index;

  const index = new Map<string, Checkin>();
  for (const row of checkins) {
    const key = `${row.habitId}\0${row.habitDate}`;
    const existing = index.get(key);
    if (!existing || row.revision >= existing.revision) {
      index.set(key, row);
    }
  }
  checkinIndexCache.set(checkins, { length: checkins.length, index });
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
  targetOverride?: number,
): boolean {
  const target = targetOverride ?? settings.target;
  if (settings.tracking === 'check') {
    return value >= 1;
  }
  if (settings.direction === 'at_most') {
    return hasEntry && value <= target;
  }
  if (target <= 0) {
    return hasEntry && value >= 0;
  }
  return value >= target;
}

export function previewProgressionTargets(
  startTarget: number,
  progression: HabitProgression,
  days: readonly number[] = [1, 50, 100],
): Array<{ day: number; target: number }> {
  return days.map((dayNum) => {
    const idx = Math.max(0, dayNum - 1);
    const steps = progression.cadence === 'daily' ? idx : Math.floor(idx / 7);
    let t = round2(startTarget + steps * progression.step);
    if (progression.maxTarget != null) t = Math.min(progression.maxTarget, t);
    if (progression.minTarget != null) t = Math.max(progression.minTarget, t);
    return { day: dayNum, target: Math.max(0, round2(t)) };
  });
}

function clampTarget(value: number, prog: HabitProgression | null): number {
  let out = round2(value);
  if (prog?.maxTarget != null) out = Math.min(prog.maxTarget, out);
  if (prog?.minTarget != null) out = Math.max(prog.minTarget, out);
  return Math.max(0, round2(out));
}

function hasComplexTimelineFeatures(habit: Habit): boolean {
  if (habit.joinedDate || habit.progression?.enabled || habit.birikenEnabled || habit.paused) {
    return true;
  }
  const versions = getSortedVersions(habit);
  for (const v of versions) {
    if (v.settings.progression?.enabled || v.settings.birikenEnabled || v.settings.paused) {
      return true;
    }
  }
  return false;
}

function resolveDayStateFromSummary(
  habit: Habit,
  s: EffectiveHabitSettings,
  summary: ProgressiveSummary,
  day: string,
  checkins: readonly Checkin[],
  _weekStart: 0 | 1,
  planned: boolean,
): ResolvedHabitState {
  const entry = checkinFor(habit.id, day, checkins);
  const hasEntry = Boolean(entry);
  const value = entry ? entry.value : 0;
  const target = s.tracking === 'check' ? 1 : summary.dayTarget;

  if (s.paused || s.archivedAt || summary.isFinished) {
    return {
      status: 'paused',
      value,
      target,
      progressRatio: 0,
      isLimitExceeded: false,
      planned: false,
      hasEntry,
      biriken: summary.birikenAfter,
      extra: summary.extra,
      birikenStale: summary.birikenStale,
      pausedDays: summary.pausedDays,
      dayIndex: summary.dayIndex,
      durationDays: summary.durationDays,
      isFinished: summary.isFinished,
    };
  }

  if (!planned && !entry) {
    return {
      status: 'unplanned',
      value: 0,
      target,
      progressRatio: 0,
      isLimitExceeded: false,
      planned: false,
      hasEntry: false,
      biriken: summary.birikenAfter,
      extra: 0,
      birikenStale: summary.birikenStale,
      pausedDays: summary.pausedDays,
      dayIndex: summary.dayIndex,
      durationDays: summary.durationDays,
      isFinished: summary.isFinished,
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
      hasEntry,
      biriken: 0,
      extra: 0,
      birikenStale: false,
      pausedDays: summary.pausedDays,
      dayIndex: summary.dayIndex,
      durationDays: summary.durationDays,
      isFinished: summary.isFinished,
    };
  }

  if (s.direction === 'at_most') {
    const exceeded = value > target;
    const ratio = target > 0 ? Math.min(1, value / target) : hasEntry && !exceeded ? 1 : 0;
    const status: HabitDayStatus = exceeded ? 'over_limit' : hasEntry ? 'done' : 'missed';
    return {
      status,
      value,
      target,
      progressRatio: ratio,
      isLimitExceeded: exceeded,
      planned,
      hasEntry,
      biriken: 0,
      extra: 0,
      birikenStale: false,
      pausedDays: summary.pausedDays,
      dayIndex: summary.dayIndex,
      durationDays: summary.durationDays,
      isFinished: summary.isFinished,
    };
  }

  const ratio = target > 0 ? Math.min(1, value / target) : hasEntry ? 1 : 0;
  const done = target > 0 ? value >= target : hasEntry && value >= 0;
  const status: HabitDayStatus = done ? 'done' : value > 0 ? 'partial' : 'missed';
  return {
    status,
    value,
    target,
    progressRatio: ratio,
    isLimitExceeded: false,
    planned,
    hasEntry,
    biriken: summary.birikenAfter,
    extra: summary.extra,
    birikenStale: summary.birikenStale,
    pausedDays: summary.pausedDays,
    dayIndex: summary.dayIndex,
    durationDays: summary.durationDays,
    isFinished: summary.isFinished,
  };
}

/**
 * Single-pass O(S) forward simulator for a habit from `habit.startDate` to `endDay`.
 * Populates both `summaries` and `states` for every requested day in `[rangeStart, endDay]`.
 */
export function evaluateHabitTimeline(
  habit: Habit,
  checkins: readonly Checkin[],
  rangeStart: string,
  endDay: string,
  weekStart: 0 | 1 = 1,
): Map<string, ResolvedHabitState> {
  const states = new Map<string, ResolvedHabitState>();
  const effectiveStart =
    habit.joinedDate && habit.joinedDate > habit.startDate ? habit.joinedDate : habit.startDate;

  // Fast path for static habits without progression, Biriken, pause, or late join
  if (!hasComplexTimelineFeatures(habit)) {
    const span = Math.max(0, diffDays(rangeStart, endDay));
    const cursor = parseDateKey(rangeStart);
    for (let i = 0; i <= span; i++) {
      const d = localDateIso(cursor);
      cursor.setDate(cursor.getDate() + 1);

      const s = settingsAt(habit, d);
      if (d < effectiveStart) {
        states.set(d, {
          status: 'unplanned',
          value: 0,
          target: s.tracking === 'check' ? 1 : round2(s.target),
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
        });
        continue;
      }

      const entry = checkinFor(habit.id, d, checkins);
      const val = entry ? entry.value : 0;
      const extra =
        s.tracking === 'quantity' && s.direction === 'at_least' && val > s.target
          ? round2(val - s.target)
          : 0;

      const planned = isStaticPlannedOn(habit, s, d, checkins, weekStart, effectiveStart);
      const summary: ProgressiveSummary = {
        dayTarget: s.tracking === 'check' ? 1 : round2(s.target),
        birikenBefore: 0,
        birikenAfter: 0,
        birikenDrained: 0,
        extra,
        birikenStaleDays: 0,
        birikenStale: false,
        elapsedActiveDays: Math.max(0, diffDays(effectiveStart, d) + 1),
        pausedDays: 0,
        durationDays: null,
        dayIndex: null,
        isFinished: false,
        joinedLateDays: 0,
        totalExtraUnits: extra,
        completedChallengeDays: 0,
      };
      states.set(d, resolveDayStateFromSummary(habit, s, summary, d, checkins, weekStart, planned));
    }
    return states;
  }

  const simStart = habit.startDate <= rangeStart ? habit.startDate : rangeStart;
  const totalSpan = Math.min(3650, Math.max(0, diffDays(simStart, endDay)));
  const isGroup = Boolean(habit.groupId);
  const joinedLateDays = Math.max(0, diffDays(habit.startDate, effectiveStart));

  let biriken = 0;
  let staleDays = 0;
  let activeProgDays = 0;
  let elapsedActiveDays = 0;
  let pausedDays = 0;
  let totalExtraUnits = 0;
  let completedChallengeDays = 0;

  let currentTarget: number | null = null;
  let prevAnchorTarget: number | null = null;

  // Weekly quota tracking across the week using actual daily targets
  let activeWeekKey = '';
  let weekDoneCount = 0;

  const cursor = parseDateKey(simStart);
  for (let i = 0; i <= totalSpan; i++) {
    const d = localDateIso(cursor);
    cursor.setDate(cursor.getDate() + 1);

    const s = settingsAt(habit, d);
    const dDuration = s.progression?.enabled ? (s.progression.durationDays ?? null) : null;

    if (d < habit.startDate) {
      if (d >= rangeStart) {
        states.set(d, {
          status: 'unplanned',
          value: 0,
          target: s.tracking === 'check' ? 1 : round2(s.target),
          progressRatio: 0,
          isLimitExceeded: false,
          planned: false,
          hasEntry: false,
          biriken: 0,
          extra: 0,
          birikenStale: false,
          pausedDays: 0,
          dayIndex: dDuration != null ? 0 : null,
          durationDays: dDuration,
          isFinished: false,
        });
      }
      continue;
    }

    const offsetFromStart = diffDays(habit.startDate, d);
    const isMemberActiveDay = d >= effectiveStart;

    const wkKey = weekStartIso(d, weekStart);
    if (wkKey !== activeWeekKey) {
      activeWeekKey = wkKey;
      weekDoneCount = 0;
    }

    if (s.paused || s.archivedAt) {
      if (isMemberActiveDay) pausedDays++;
      if (d >= rangeStart) {
        const fallbackTarget = currentTarget ?? clampTarget(s.target, s.progression);
        const summary: ProgressiveSummary = {
          dayTarget: s.tracking === 'check' ? 1 : fallbackTarget,
          birikenBefore: biriken,
          birikenAfter: biriken,
          birikenDrained: 0,
          extra: 0,
          birikenStaleDays: staleDays,
          birikenStale: biriken > 0 && staleDays >= 7,
          elapsedActiveDays,
          pausedDays,
          durationDays: dDuration,
          dayIndex:
            dDuration != null
              ? Math.min(dDuration, isGroup ? offsetFromStart + 1 : elapsedActiveDays)
              : null,
          isFinished: false,
          joinedLateDays,
          totalExtraUnits,
          completedChallengeDays,
        };
        states.set(d, resolveDayStateFromSummary(habit, s, summary, d, checkins, weekStart, false));
      }
      continue;
    }

    if (dDuration != null) {
      const elapsedForDuration = isGroup ? offsetFromStart : elapsedActiveDays;
      if (elapsedForDuration >= dDuration) {
        if (d >= rangeStart) {
          const fallbackTarget = currentTarget ?? clampTarget(s.target, s.progression);
          const summary: ProgressiveSummary = {
            dayTarget: s.tracking === 'check' ? 1 : fallbackTarget,
            birikenBefore: biriken,
            birikenAfter: biriken,
            birikenDrained: 0,
            extra: 0,
            birikenStaleDays: staleDays,
            birikenStale: biriken > 0 && staleDays >= 7,
            elapsedActiveDays,
            pausedDays,
            durationDays: dDuration,
            dayIndex: dDuration,
            isFinished: true,
            joinedLateDays,
            totalExtraUnits,
            completedChallengeDays,
          };
          states.set(
            d,
            resolveDayStateFromSummary(habit, s, summary, d, checkins, weekStart, false),
          );
        }
        continue;
      }
    }

    // Incremental progressive target: preserves past targets when step/cadence changes mid-challenge
    const progIdx = isGroup ? offsetFromStart : activeProgDays;
    let dTarget: number;
    if (s.tracking !== 'quantity') {
      dTarget = 1;
    } else if (!s.progression?.enabled) {
      dTarget = round2(s.target);
      currentTarget = dTarget;
      prevAnchorTarget = s.target;
    } else {
      if (currentTarget === null || prevAnchorTarget !== s.target) {
        currentTarget = clampTarget(s.target, s.progression);
        prevAnchorTarget = s.target;
      } else if (progIdx > 0) {
        const shouldStep =
          s.progression.cadence === 'daily' ||
          (s.progression.cadence === 'weekly' && progIdx % 7 === 0);
        if (shouldStep) {
          currentTarget = clampTarget(currentTarget + s.progression.step, s.progression);
        }
      }
      dTarget = currentTarget;
    }

    if (!isGroup) activeProgDays++;
    if (isMemberActiveDay) elapsedActiveDays++;

    if (!isMemberActiveDay) {
      if (d >= rangeStart) {
        const summary: ProgressiveSummary = {
          dayTarget: dTarget,
          birikenBefore: 0,
          birikenAfter: 0,
          birikenDrained: 0,
          extra: 0,
          birikenStaleDays: 0,
          birikenStale: false,
          elapsedActiveDays: 0,
          pausedDays: 0,
          durationDays: dDuration,
          dayIndex: dDuration != null ? Math.min(dDuration, offsetFromStart + 1) : null,
          isFinished: false,
          joinedLateDays,
          totalExtraUnits: 0,
          completedChallengeDays: 0,
        };
        states.set(d, resolveDayStateFromSummary(habit, s, summary, d, checkins, weekStart, false));
      }
      continue;
    }

    if (habit.birikenResetAt && d === habit.birikenResetAt) {
      biriken = 0;
      staleDays = 0;
    }

    const entry = checkinFor(habit.id, d, checkins);
    const hasEntry = Boolean(entry);
    const val = entry ? entry.value : 0;

    let planned = true;
    if (s.schedule.type === 'weekdays') {
      planned = s.schedule.days.includes(parseDateKey(d).getDay());
    } else if (s.schedule.type === 'weekly_quota') {
      if (hasEntry && (val > 0 || s.direction === 'at_most')) {
        planned = true;
      } else {
        planned = weekDoneCount < s.schedule.timesPerWeek;
      }
    }

    const isDoneToday = isHabitDoneValue(s, val, hasEntry, dTarget);
    if (hasEntry && isDoneToday) {
      weekDoneCount++;
      completedChallengeDays++;
    }

    const birikenActive =
      s.tracking === 'quantity' && s.direction === 'at_least' && Boolean(s.birikenEnabled);
    const cap = birikenActive ? round2(dTarget * (s.birikenCapMult || 2)) : 0;
    const beforeThisDay = birikenActive ? Math.min(cap, biriken) : 0;
    let drainedThisDay = 0;
    let extraThisDay = 0;

    // Settle Biriken for days on/after birikenResetAt (never accrue Biriken on weekly_quota uncompleted filler days)
    const allowQuotaBiriken =
      s.schedule.type !== 'weekly_quota' || hasEntry || weekDoneCount < s.schedule.timesPerWeek;
    if (
      birikenActive &&
      planned &&
      allowQuotaBiriken &&
      (!habit.birikenResetAt || d >= habit.birikenResetAt)
    ) {
      const shouldSettle = d < endDay || (d === endDay && hasEntry);
      if (shouldSettle) {
        if (val >= dTarget) {
          const surplus = round2(val - dTarget);
          drainedThisDay = round2(Math.min(beforeThisDay, surplus));
          biriken = round2(beforeThisDay - drainedThisDay);
          extraThisDay = round2(surplus - drainedThisDay);
          if (biriken === 0 || drainedThisDay > 0) staleDays = 0;
          else staleDays++;
        } else {
          const deficit = round2(dTarget - val);
          biriken = Math.min(cap, round2(beforeThisDay + deficit));
          if (biriken > 0) staleDays++;
        }
      } else {
        biriken = beforeThisDay;
      }
    } else if (s.tracking === 'quantity' && s.direction === 'at_least' && val > dTarget) {
      extraThisDay = round2(val - dTarget);
      if (!birikenActive) {
        biriken = 0;
        staleDays = 0;
      }
    } else if (!birikenActive) {
      biriken = 0;
      staleDays = 0;
    }

    totalExtraUnits = round2(totalExtraUnits + extraThisDay);

    if (d >= rangeStart) {
      const summary: ProgressiveSummary = {
        dayTarget: dTarget,
        birikenBefore: beforeThisDay,
        birikenAfter: biriken,
        birikenDrained: drainedThisDay,
        extra: extraThisDay,
        birikenStaleDays: staleDays,
        birikenStale: biriken > 0 && staleDays >= 7,
        elapsedActiveDays,
        pausedDays,
        durationDays: dDuration,
        dayIndex:
          dDuration != null
            ? Math.min(dDuration, isGroup ? offsetFromStart + 1 : elapsedActiveDays)
            : null,
        isFinished: false,
        joinedLateDays,
        totalExtraUnits,
        completedChallengeDays,
      };
      states.set(d, resolveDayStateFromSummary(habit, s, summary, d, checkins, weekStart, planned));
    }
  }

  return states;
}

function isStaticPlannedOn(
  habit: Habit,
  s: EffectiveHabitSettings,
  day: string,
  checkins: readonly Checkin[],
  weekStart: 0 | 1,
  effectiveStart: string,
): boolean {
  if (day < effectiveStart || s.paused || s.archivedAt) return false;
  if (s.schedule.type === 'daily') return true;
  if (s.schedule.type === 'weekdays') {
    return s.schedule.days.includes(parseDateKey(day).getDay());
  }
  const todayEntry = checkinFor(habit.id, day, checkins);
  if (todayEntry && (todayEntry.value > 0 || s.direction === 'at_most')) return true;
  const days = weekDaysIso(day, weekStart);
  let doneCount = 0;
  for (const d of days) {
    if (d === day || d < effectiveStart) continue;
    const ds = settingsAt(habit, d);
    if (ds.paused || ds.archivedAt) continue;
    const entry = checkinFor(habit.id, d, checkins);
    if (entry && isHabitDoneValue(ds, entry.value, true)) {
      doneCount++;
    }
  }
  return doneCount < s.schedule.timesPerWeek;
}

export function resolveProgressiveSummary(
  habit: Habit,
  checkins: readonly Checkin[],
  day: string,
  weekStart: 0 | 1 = 1,
): ProgressiveSummary {
  const effectiveStart =
    habit.joinedDate && habit.joinedDate > habit.startDate ? habit.joinedDate : habit.startDate;
  const joinedLateDays = Math.max(0, diffDays(habit.startDate, effectiveStart));
  const targetSettings = settingsAt(habit, day);
  const durationDays = targetSettings.progression?.enabled
    ? (targetSettings.progression.durationDays ?? null)
    : null;

  if (!hasComplexTimelineFeatures(habit) && day >= effectiveStart) {
    const entry = checkinFor(habit.id, day, checkins);
    const val = entry ? entry.value : 0;
    const extra =
      targetSettings.tracking === 'quantity' &&
      targetSettings.direction === 'at_least' &&
      val > targetSettings.target
        ? round2(val - targetSettings.target)
        : 0;
    return {
      dayTarget: targetSettings.tracking === 'check' ? 1 : round2(targetSettings.target),
      birikenBefore: 0,
      birikenAfter: 0,
      birikenDrained: 0,
      extra,
      birikenStaleDays: 0,
      birikenStale: false,
      elapsedActiveDays: Math.max(0, diffDays(effectiveStart, day) + 1),
      pausedDays: 0,
      durationDays: null,
      dayIndex: null,
      isFinished: false,
      joinedLateDays: 0,
      totalExtraUnits: extra,
      completedChallengeDays: 0,
    };
  }

  // Run single-pass up to `day` and extract summary metrics
  const timeline = evaluateHabitTimeline(habit, checkins, day, day, weekStart);
  const st = timeline.get(day);
  if (!st) {
    return {
      dayTarget: targetSettings.tracking === 'check' ? 1 : round2(targetSettings.target),
      birikenBefore: 0,
      birikenAfter: 0,
      birikenDrained: 0,
      extra: 0,
      birikenStaleDays: 0,
      birikenStale: false,
      elapsedActiveDays: 0,
      pausedDays: 0,
      durationDays,
      dayIndex: durationDays != null ? 0 : null,
      isFinished: false,
      joinedLateDays,
      totalExtraUnits: 0,
      completedChallengeDays: 0,
    };
  }

  // For callers needing birikenBefore or totalExtraUnits, compute quickly over same loop
  const isGroup = Boolean(habit.groupId);
  const totalSpan = Math.min(3650, Math.max(0, diffDays(habit.startDate, day)));
  let birikenBefore = 0;
  let totalExtraUnits = 0;
  let completedChallengeDays = 0;
  if (day >= effectiveStart) {
    const fullMap = evaluateHabitTimeline(habit, checkins, habit.startDate, day, weekStart);
    const prevDay = addDays(day, -1);
    birikenBefore = prevDay >= effectiveStart ? (fullMap.get(prevDay)?.biriken ?? 0) : 0;
    for (const [, val] of fullMap) {
      totalExtraUnits = round2(totalExtraUnits + val.extra);
      if (val.status === 'done') completedChallengeDays++;
    }
  }

  return {
    dayTarget: st.target,
    birikenBefore: habit.birikenResetAt && day === habit.birikenResetAt ? 0 : birikenBefore,
    birikenAfter: st.biriken,
    birikenDrained: 0,
    extra: st.extra,
    birikenStaleDays: st.birikenStale ? 7 : 0,
    birikenStale: st.birikenStale,
    elapsedActiveDays: isGroup ? Math.max(0, totalSpan + 1 - joinedLateDays) : (st.dayIndex ?? 0),
    pausedDays: st.pausedDays,
    durationDays: st.durationDays,
    dayIndex: st.dayIndex,
    isFinished: st.isFinished,
    joinedLateDays,
    totalExtraUnits,
    completedChallengeDays,
  };
}
