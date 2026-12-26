import type { Checkin, Habit } from '../schemas/habit';
import { addDays, diffDays, formatShortDateTr, localDateIso } from './date';
import { type ResolvedHabitState, evaluateHabitTimeline, settingsAt } from './progression';
import { isActiveOn, stateFor } from './rules';

export interface DailyCompletionSummary {
  completed: number;
  planned: number;
  percent: number;
}

export interface HabitStreakSummary {
  current: number;
  best: number;
}

export interface TrendPoint {
  date: string;
  label: string;
  percent: number;
  completed: number;
  planned: number;
}

export interface HeatmapDay {
  date: string;
  status: 'done' | 'partial' | 'missed' | 'over_limit' | 'unplanned';
  percent: number;
  completed: number;
  planned: number;
}

export interface HabitBreakdownItem {
  habitId: string;
  name: string;
  rate: number;
  currentStreak: number;
  completedDays: number;
  plannedDays: number;
}

export interface PeriodStatsResult {
  completionRate: number;
  totalCheckins: number;
  bestStreak: number;
  trendPoints: TrendPoint[];
  heatmapDays: HeatmapDay[];
  habitBreakdown: HabitBreakdownItem[];
}

export function dailyCompletion(
  habits: readonly Habit[],
  checkins: readonly Checkin[],
  day: string,
  weekStart: 0 | 1 = 1,
): DailyCompletionSummary {
  let planned = 0;
  let completed = 0;
  for (const h of habits) {
    const st = stateFor(h, day, checkins, weekStart);
    if (!st.planned) continue;
    planned++;
    if (st.status === 'done') completed++;
  }
  const percent = planned > 0 ? Math.round((completed / planned) * 100) : 0;
  return { completed, planned, percent };
}

function computeStreakFromTimeline(
  timeline: Map<string, ResolvedHabitState>,
  habit: Habit,
  startDay: string,
  today: string,
): HabitStreakSummary {
  const totalDays = Math.min(365, Math.max(1, diffDays(startDay, today) + 1));
  let best = 0;
  let running = 0;

  for (let i = totalDays - 1; i >= 0; i--) {
    const day = addDays(today, -i);
    if (!isActiveOn(habit, day)) continue;
    const st = timeline.get(day);
    if (!st || !st.planned) continue;

    if (st.status === 'done') {
      running++;
      if (running > best) best = running;
    } else if (day < today) {
      running = 0;
    }
  }

  let current = 0;
  for (let i = 0; i < totalDays; i++) {
    const day = addDays(today, -i);
    if (!isActiveOn(habit, day)) continue;
    const st = timeline.get(day);
    if (!st || !st.planned) continue;

    if (st.status === 'done') {
      current++;
    } else if (day !== today) {
      break;
    }
  }

  return { current, best: Math.max(best, current) };
}

export function habitStreak(
  habit: Habit,
  checkins: readonly Checkin[],
  today: string = localDateIso(),
  weekStart: 0 | 1 = 1,
): HabitStreakSummary {
  const start = habit.startDate <= today ? habit.startDate : today;
  const clampedStart = diffDays(start, today) >= 365 ? addDays(today, -364) : start;
  const timeline = evaluateHabitTimeline(habit, checkins, clampedStart, today, weekStart);
  return computeStreakFromTimeline(timeline, habit, clampedStart, today);
}

export function overallCurrentStreak(
  habits: readonly Habit[],
  checkins: readonly Checkin[],
  today: string = localDateIso(),
  weekStart: 0 | 1 = 1,
): number {
  if (habits.length === 0) return 0;
  const rangeStart = addDays(today, -364);
  const timelines = habits.map((h) => ({
    habit: h,
    map: evaluateHabitTimeline(h, checkins, rangeStart, today, weekStart),
  }));

  let streak = 0;
  for (let i = 0; i < 365; i++) {
    const day = addDays(today, -i);
    let planned = 0;
    let completed = 0;
    for (const { map } of timelines) {
      const st = map.get(day);
      if (!st || !st.planned) continue;
      planned++;
      if (st.status === 'done') completed++;
    }
    if (planned === 0) continue;
    if (completed > 0) {
      streak++;
    } else if (day !== today) {
      break;
    }
  }
  return streak;
}

export function daysSinceLastCheckin(
  checkins: readonly Checkin[],
  today: string = localDateIso(),
  habits?: readonly Habit[],
): number | null {
  const atMostIds = new Set(
    (habits ?? []).filter((h) => h.direction === 'at_most').map((h) => h.id),
  );
  const active = checkins.filter(
    (c) => !c.deleted && (c.value > 0 || atMostIds.has(c.habitId)) && c.habitDate <= today,
  );
  if (active.length === 0) return null;
  let latestDay = active[0]?.habitDate ?? today;
  for (const row of active) {
    if (row.habitDate > latestDay) latestDay = row.habitDate;
  }
  return Math.max(0, diffDays(latestDay, today));
}

export function periodStatistics(
  habits: readonly Habit[],
  checkins: readonly Checkin[],
  period: 'week' | 'month' | 'year',
  today: string = localDateIso(),
  weekStart: 0 | 1 = 1,
): PeriodStatsResult {
  const dayCount = period === 'week' ? 7 : period === 'month' ? 30 : 365;
  const rangeStart = addDays(today, -(dayCount - 1));
  const streakStart = addDays(today, -364);

  // Single O(H * S) pass across all habits instead of O(H * D^2)
  const timelines = habits.map((habit) => ({
    habit,
    map: evaluateHabitTimeline(habit, checkins, streakStart, today, weekStart),
  }));

  let totalPlanned = 0;
  let totalCompleted = 0;
  const trendPoints: TrendPoint[] = [];
  const heatmapDays: HeatmapDay[] = [];
  const heatmapSpan = period === 'week' ? 7 : period === 'month' ? 30 : 84;

  // Bucket accumulator for yearly 30-day average trend points
  let bucketPlanned = 0;
  let bucketCompleted = 0;

  for (let i = dayCount - 1; i >= 0; i--) {
    const day = addDays(today, -i);
    let planned = 0;
    let completed = 0;
    let hasOverLimit = false;

    for (const { map } of timelines) {
      const st = map.get(day);
      if (!st) continue;
      if (st.status === 'over_limit') hasOverLimit = true;
      if (!st.planned) continue;
      planned++;
      if (st.status === 'done') completed++;
    }

    totalPlanned += planned;
    totalCompleted += completed;
    const percent = planned > 0 ? Math.round((completed / planned) * 100) : 0;

    if (period === 'year') {
      bucketPlanned += planned;
      bucketCompleted += completed;
      if (i % 30 === 0 || i === 0) {
        const avgPct = bucketPlanned > 0 ? Math.round((bucketCompleted / bucketPlanned) * 100) : 0;
        trendPoints.push({
          date: day,
          label: formatShortDateTr(day),
          percent: avgPct,
          completed: bucketCompleted,
          planned: bucketPlanned,
        });
        bucketPlanned = 0;
        bucketCompleted = 0;
      }
    } else {
      trendPoints.push({
        date: day,
        label: formatShortDateTr(day),
        percent,
        completed,
        planned,
      });
    }

    if (i < heatmapSpan) {
      const status: HeatmapDay['status'] = hasOverLimit
        ? 'over_limit'
        : planned === 0
          ? 'unplanned'
          : completed >= planned
            ? 'done'
            : completed > 0
              ? 'partial'
              : 'missed';
      heatmapDays.push({
        date: day,
        status,
        percent,
        completed,
        planned,
      });
    }
  }

  let bestStreak = 0;
  const habitBreakdown: HabitBreakdownItem[] = [];

  for (const { habit, map } of timelines) {
    let plannedDays = 0;
    let completedDays = 0;
    for (let i = dayCount - 1; i >= 0; i--) {
      const day = addDays(today, -i);
      const st = map.get(day);
      if (!st || !st.planned) continue;
      plannedDays++;
      if (st.status === 'done') completedDays++;
    }

    // Include habits that are either currently unarchived or had planned days in this period
    if (habit.archivedAt && plannedDays === 0) continue;

    const sStart = habit.startDate <= today ? habit.startDate : today;
    const clampedStart = diffDays(sStart, today) >= 365 ? streakStart : sStart;
    const streaks = computeStreakFromTimeline(map, habit, clampedStart, today);
    if (streaks.best > bestStreak) bestStreak = streaks.best;

    habitBreakdown.push({
      habitId: habit.id,
      name: habit.name,
      rate: plannedDays > 0 ? Math.round((completedDays / plannedDays) * 100) : 0,
      currentStreak: streaks.current,
      completedDays,
      plannedDays,
    });
  }

  habitBreakdown.sort((a, b) => b.rate - a.rate);

  const habitMap = new Map(habits.map((h) => [h.id, h]));
  const totalCheckins = checkins.filter((c) => {
    if (c.deleted || c.habitDate < rangeStart || c.habitDate > today) return false;
    const h = habitMap.get(c.habitId);
    if (!h) return false;
    const dir = settingsAt(h, c.habitDate).direction;
    return c.value > 0 || dir === 'at_most';
  }).length;

  return {
    completionRate: totalPlanned > 0 ? Math.round((totalCompleted / totalPlanned) * 100) : 0,
    totalCheckins,
    bestStreak,
    trendPoints,
    heatmapDays,
    habitBreakdown,
  };
}
