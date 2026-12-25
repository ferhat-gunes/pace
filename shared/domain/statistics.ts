import type { Checkin, Habit } from '../schemas/habit';
import { addDays, diffDays, formatShortDateTr, localDateIso } from './date';
import { isActiveOn, isPlannedOn, stateFor } from './rules';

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
  const plannedHabits = habits.filter((h) => isPlannedOn(h, day, checkins, weekStart));
  const completed = plannedHabits.filter(
    (h) => stateFor(h, day, checkins, weekStart).status === 'done',
  ).length;
  const planned = plannedHabits.length;
  const percent = planned > 0 ? Math.round((completed / planned) * 100) : 0;
  return { completed, planned, percent };
}

export function habitStreak(
  habit: Habit,
  checkins: readonly Checkin[],
  today: string = localDateIso(),
  weekStart: 0 | 1 = 1,
): HabitStreakSummary {
  const start = habit.startDate <= today ? habit.startDate : today;
  const totalDays = Math.min(365, Math.max(1, diffDays(start, today) + 1));

  let best = 0;
  let running = 0;

  for (let i = totalDays - 1; i >= 0; i--) {
    const day = addDays(today, -i);
    if (!isActiveOn(habit, day)) continue;
    const planned = isPlannedOn(habit, day, checkins, weekStart);
    if (!planned) continue;

    const state = stateFor(habit, day, checkins, weekStart);
    if (state.status === 'done') {
      running++;
      if (running > best) best = running;
    } else if (day < today) {
      running = 0;
    }
  }

  // Current streak walks backwards from today (allowing today to be pending without breaking yesterday's streak)
  let current = 0;
  for (let i = 0; i < totalDays; i++) {
    const day = addDays(today, -i);
    if (!isActiveOn(habit, day)) continue;
    if (!isPlannedOn(habit, day, checkins, weekStart)) continue;

    const state = stateFor(habit, day, checkins, weekStart);
    if (state.status === 'done') {
      current++;
    } else if (day !== today) {
      break;
    }
  }

  return { current, best: Math.max(best, current) };
}

export function overallCurrentStreak(
  habits: readonly Habit[],
  checkins: readonly Checkin[],
  today: string = localDateIso(),
  weekStart: 0 | 1 = 1,
): number {
  const activeHabits = habits.filter((h) => !h.archivedAt && !h.paused);
  if (activeHabits.length === 0) return 0;

  let streak = 0;
  for (let i = 0; i < 365; i++) {
    const day = addDays(today, -i);
    const { completed, planned } = dailyCompletion(activeHabits, checkins, day, weekStart);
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
): number | null {
  const active = checkins.filter((c) => !c.deleted && c.value > 0 && c.habitDate <= today);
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
  const activeHabits = habits.filter((h) => !h.archivedAt);

  let totalPlanned = 0;
  let totalCompleted = 0;
  const trendPoints: TrendPoint[] = [];
  const heatmapDays: HeatmapDay[] = [];

  const heatmapSpan = period === 'week' ? 7 : period === 'month' ? 30 : 84;

  for (let i = dayCount - 1; i >= 0; i--) {
    const day = addDays(today, -i);
    const summary = dailyCompletion(activeHabits, checkins, day, weekStart);
    totalPlanned += summary.planned;
    totalCompleted += summary.completed;

    const hasOverLimit = activeHabits.some(
      (h) => stateFor(h, day, checkins, weekStart).status === 'over_limit',
    );

    if (period !== 'year' || i % 30 === 0 || i === 0) {
      trendPoints.push({
        date: day,
        label: formatShortDateTr(day),
        percent: summary.percent,
        completed: summary.completed,
        planned: summary.planned,
      });
    }

    if (i < heatmapSpan) {
      const status: HeatmapDay['status'] = hasOverLimit
        ? 'over_limit'
        : summary.planned === 0
          ? 'unplanned'
          : summary.completed >= summary.planned
            ? 'done'
            : summary.completed > 0
              ? 'partial'
              : 'missed';
      heatmapDays.push({
        date: day,
        status,
        percent: summary.percent,
        completed: summary.completed,
        planned: summary.planned,
      });
    }
  }

  let bestStreak = 0;
  const habitBreakdown: HabitBreakdownItem[] = activeHabits.map((habit) => {
    let plannedDays = 0;
    let completedDays = 0;
    for (let i = dayCount - 1; i >= 0; i--) {
      const day = addDays(today, -i);
      if (!isPlannedOn(habit, day, checkins, weekStart)) continue;
      plannedDays++;
      if (stateFor(habit, day, checkins, weekStart).status === 'done') {
        completedDays++;
      }
    }
    const streaks = habitStreak(habit, checkins, today, weekStart);
    if (streaks.best > bestStreak) bestStreak = streaks.best;

    return {
      habitId: habit.id,
      name: habit.name,
      rate: plannedDays > 0 ? Math.round((completedDays / plannedDays) * 100) : 0,
      currentStreak: streaks.current,
      completedDays,
      plannedDays,
    };
  });

  habitBreakdown.sort((a, b) => b.rate - a.rate);

  const totalCheckins = checkins.filter(
    (c) =>
      !c.deleted &&
      c.value > 0 &&
      c.habitDate >= addDays(today, -(dayCount - 1)) &&
      c.habitDate <= today,
  ).length;

  return {
    completionRate: totalPlanned > 0 ? Math.round((totalCompleted / totalPlanned) * 100) : 0,
    totalCheckins,
    bestStreak,
    trendPoints,
    heatmapDays,
    habitBreakdown,
  };
}
