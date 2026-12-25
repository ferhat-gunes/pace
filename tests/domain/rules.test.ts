import { settingsAt, stateFor } from '@shared/domain';
import type { Checkin, Habit } from '@shared/schemas';
import { describe, expect, it } from 'vitest';

const baseHabit: Habit = {
  id: 'h1',
  userId: 'u1',
  groupId: null,
  name: 'Su İç',
  tracking: 'quantity',
  direction: 'at_least',
  unit: 'ml',
  target: 2000,
  schedule: { type: 'daily' },
  reminderTime: null,
  startDate: '2026-12-01',
  paused: false,
  archivedAt: null,
  versions: [
    {
      id: 'v1',
      habitId: 'h1',
      effectiveFrom: '2026-12-01',
      settings: {
        name: 'Su İç',
        tracking: 'quantity',
        direction: 'at_least',
        unit: 'ml',
        target: 2000,
        schedule: { type: 'daily' },
        reminderTime: null,
        paused: false,
        archivedAt: null,
      },
      createdAt: '2026-12-01T08:00:00Z',
    },
    {
      id: 'v2',
      habitId: 'h1',
      effectiveFrom: '2026-12-10',
      settings: {
        name: 'Su İç',
        tracking: 'quantity',
        direction: 'at_least',
        unit: 'ml',
        target: 3000,
        schedule: { type: 'daily' },
        reminderTime: null,
        paused: false,
        archivedAt: null,
      },
      createdAt: '2026-12-10T08:00:00Z',
    },
  ],
  createdAt: '2026-12-01T08:00:00Z',
  updatedAt: '2026-12-10T08:00:00Z',
};

describe('rules domain', () => {
  it('preserves historical target via effective-dated habit_versions', () => {
    expect(settingsAt(baseHabit, '2026-12-05').target).toBe(2000);
    expect(settingsAt(baseHabit, '2026-12-10').target).toBe(3000);
  });

  it('evaluates quantity at_least and over_limit at_most correctly', () => {
    const checkins: Checkin[] = [
      {
        id: 'c1',
        userId: 'u1',
        habitId: 'h1',
        habitDate: '2026-12-05',
        value: 2000,
        revision: 1,
        note: '',
        idempotencyKey: 'k1',
        deleted: false,
        createdAt: '2026-12-05T10:00:00Z',
        updatedAt: '2026-12-05T10:00:00Z',
      },
    ];

    expect(stateFor(baseHabit, '2026-12-05', checkins).status).toBe('done');

    const limitHabit: Habit = {
      ...baseHabit,
      id: 'h2',
      direction: 'at_most',
      target: 60,
      unit: 'dk',
      versions: [],
    };
    const baseCheckin = checkins[0];
    if (!baseCheckin) throw new Error('Expected base checkin');
    const limitCheckins: Checkin[] = [
      { ...baseCheckin, id: 'c2', habitId: 'h2', habitDate: '2026-12-12', value: 75 },
    ];
    const limitState = stateFor(limitHabit, '2026-12-12', limitCheckins);
    expect(limitState.status).toBe('over_limit');
    expect(limitState.isLimitExceeded).toBe(true);
  });
});
