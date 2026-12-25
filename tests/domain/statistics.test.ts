import {
  dailyCompletion,
  daysSinceLastCheckin,
  habitStreak,
  periodStatistics,
} from '@shared/domain';
import type { Checkin, Habit } from '@shared/schemas';
import { describe, expect, it } from 'vitest';

const checkHabit: Habit = {
  id: 'h1',
  userId: 'u1',
  groupId: null,
  name: 'Erken Yat',
  tracking: 'check',
  direction: 'at_least',
  unit: '',
  target: 1,
  schedule: { type: 'daily' },
  reminderTime: null,
  startDate: '2026-12-20',
  paused: false,
  archivedAt: null,
  versions: [],
  createdAt: '2026-12-20T08:00:00Z',
  updatedAt: '2026-12-20T08:00:00Z',
};

const makeCheckin = (day: string, value = 1): Checkin => ({
  id: `c-${day}`,
  userId: 'u1',
  habitId: 'h1',
  habitDate: day,
  value,
  revision: 1,
  note: '',
  idempotencyKey: `k-${day}`,
  deleted: false,
  createdAt: `${day}T10:00:00Z`,
  updatedAt: `${day}T10:00:00Z`,
});

describe('statistics domain', () => {
  it('computes dailyCompletion, streak, and periodStatistics accurately', () => {
    const checkins = [
      makeCheckin('2026-12-22', 1),
      makeCheckin('2026-12-23', 1),
      makeCheckin('2026-12-24', 1),
    ];

    expect(dailyCompletion([checkHabit], checkins, '2026-12-24')).toEqual({
      completed: 1,
      planned: 1,
      percent: 100,
    });

    const streaks = habitStreak(checkHabit, checkins, '2026-12-25');
    expect(streaks.current).toBe(3);
    expect(streaks.best).toBe(3);

    const period = periodStatistics([checkHabit], checkins, 'week', '2026-12-25');
    expect(period.totalCheckins).toBe(3);
    expect(period.bestStreak).toBe(3);
  });

  it('computes daysSinceLastCheckin for comeback banner', () => {
    const oldCheckins = [makeCheckin('2026-12-10', 1)];
    expect(daysSinceLastCheckin(oldCheckins, '2026-12-15')).toBe(5);
    expect(daysSinceLastCheckin([], '2026-12-15')).toBeNull();
  });
});
