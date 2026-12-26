import {
  daysSinceLastCheckin,
  periodStatistics,
  resolveProgressiveSummary,
  round2,
  stateFor,
} from '@shared/domain';
import type { Checkin, Habit } from '@shared/schemas';
import { describe, expect, it } from 'vitest';

function makeHabit(overrides: Partial<Habit> = {}): Habit {
  return {
    id: 'h-prog',
    userId: 'u1',
    groupId: null,
    name: '100 Gün Şınav',
    tracking: 'quantity',
    direction: 'at_least',
    unit: 'şınav',
    target: 10,
    schedule: { type: 'daily' },
    reminderTime: null,
    startDate: '2026-12-01',
    paused: false,
    archivedAt: null,
    progression: {
      enabled: true,
      cadence: 'daily',
      step: 1,
      durationDays: 100,
      minTarget: null,
      maxTarget: null,
    },
    birikenEnabled: true,
    birikenCapMult: 2,
    birikenResetAt: null,
    templateHabitId: null,
    joinedDate: null,
    versions: [],
    createdAt: '2026-12-01T08:00:00Z',
    updatedAt: '2026-12-01T08:00:00Z',
    ...overrides,
  };
}

function makeCheckin(habitId: string, habitDate: string, value: number): Checkin {
  return {
    id: `c-${habitId}-${habitDate}`,
    userId: 'u1',
    habitId,
    habitDate,
    value,
    revision: 1,
    note: '',
    idempotencyKey: `k-${habitId}-${habitDate}`,
    deleted: false,
    createdAt: `${habitDate}T10:00:00Z`,
    updatedAt: `${habitDate}T10:00:00Z`,
  };
}

describe('progressive habits and Biriken engine', () => {
  it('computes daily/weekly progression with maxTarget, minTarget, and round2', () => {
    const pushup = makeHabit();
    expect(stateFor(pushup, '2026-12-01', []).target).toBe(10);
    expect(stateFor(pushup, '2026-12-10', []).target).toBe(19);

    const run = makeHabit({
      id: 'h-run',
      name: 'Koşu',
      target: 2,
      unit: 'km',
      progression: {
        enabled: true,
        cadence: 'weekly',
        step: 0.3,
        durationDays: 90,
        minTarget: null,
        maxTarget: 5,
      },
      birikenEnabled: false,
    });
    expect(stateFor(run, '2026-12-01', []).target).toBe(2);
    expect(stateFor(run, '2026-12-08', []).target).toBe(2.3);
    expect(stateFor(run, '2026-12-15', []).target).toBe(2.6);
    expect(round2(2 + 3 * 0.3)).toBe(2.9);
  });

  it('accrues Biriken up to 2x cap, drains with surplus, and never deducts extra from tomorrow', () => {
    const h = makeHabit({ target: 10 });
    // Day 1 (Dec 1): target 10, user does 0 -> missing 10 -> Biriken = 10
    // Day 2 (Dec 2): target 11, user does 5 -> missing 6 -> Biriken = 16 (cap = 22)
    // Day 3 (Dec 3): target 12, user does 17 (+5) -> drains 5 -> Biriken = 11, extra = 0
    // Day 4 (Dec 4): target 13 -> still 13 (extra never lowers tomorrow)
    const checkins = [
      makeCheckin('h-prog', '2026-12-02', 5),
      makeCheckin('h-prog', '2026-12-03', 17),
    ];

    const d2 = stateFor(h, '2026-12-02', checkins);
    expect(d2.biriken).toBe(16);
    expect(d2.extra).toBe(0);

    const d3 = stateFor(h, '2026-12-03', checkins);
    expect(d3.status).toBe('done');
    expect(d3.biriken).toBe(11);
    expect(d3.extra).toBe(0);

    // Day 4 with 25 (+12): drains remaining 11, leaves +1 ekstra
    const d4Checkins = [...checkins, makeCheckin('h-prog', '2026-12-04', 25)];
    const d4 = stateFor(h, '2026-12-04', d4Checkins);
    expect(d4.target).toBe(13);
    expect(d4.biriken).toBe(0);
    expect(d4.extra).toBe(1);

    // Day 5 target is unaffected by Day 4's +1 ekstra
    expect(stateFor(h, '2026-12-05', d4Checkins).target).toBe(14);
  });

  it('caps Biriken at 2x dayTarget and supports birikenResetAt', () => {
    const h = makeHabit({ target: 10, birikenCapMult: 2 });
    // 5 missed days: Dec 1..5. On Dec 6, target is 15 -> cap is 30
    const beforeReset = resolveProgressiveSummary(h, [], '2026-12-06');
    expect(beforeReset.birikenBefore).toBeLessThanOrEqual(beforeReset.dayTarget * 2);

    const resetHabit = makeHabit({ target: 10, birikenResetAt: '2026-12-05' });
    const onResetDay = resolveProgressiveSummary(resetHabit, [], '2026-12-05');
    expect(onResetDay.birikenBefore).toBe(0);
    // Missing the reset day itself accrues normally on the following day
    const dayAfterReset = resolveProgressiveSummary(resetHabit, [], '2026-12-06');
    expect(dayAfterReset.birikenBefore).toBe(14);
  });

  it('handles at_most progressive reduction to 0 and counts value=0 checkins in statistics', () => {
    const smoke = makeHabit({
      id: 'h-smoke',
      name: 'Sigara',
      direction: 'at_most',
      target: 2,
      unit: 'adet',
      progression: {
        enabled: true,
        cadence: 'weekly',
        step: -1,
        durationDays: 30,
        minTarget: 0,
        maxTarget: null,
      },
      birikenEnabled: true, // must be forced off for at_most!
    });

    const checkins = [makeCheckin('h-smoke', '2026-12-15', 0)];
    const s = stateFor(smoke, '2026-12-15', checkins);
    expect(s.target).toBe(0);
    expect(s.status).toBe('done');
    expect(s.biriken).toBe(0);

    // P0 bug fix: 0-value checkins on at_most count as active checkins and prevent false comeback banner
    expect(daysSinceLastCheckin(checkins, '2026-12-16', [smoke])).toBe(1);
    const stats = periodStatistics([smoke], checkins, 'week', '2026-12-16');
    expect(stats.totalCheckins).toBe(1);
  });

  it('freezes individual pause & shifts end date, while group habit keeps fixed end date & protects late joiner', () => {
    const indHabit = makeHabit({
      target: 10,
      progression: {
        enabled: true,
        cadence: 'daily',
        step: 1,
        durationDays: 5,
        minTarget: null,
        maxTarget: null,
      },
      versions: [
        {
          id: 'v1',
          habitId: 'h-prog',
          effectiveFrom: '2026-12-01',
          settings: {
            name: '100 Gün Şınav',
            tracking: 'quantity',
            direction: 'at_least',
            unit: 'şınav',
            target: 10,
            schedule: { type: 'daily' },
            reminderTime: null,
            paused: false,
            archivedAt: null,
          },
          createdAt: '2026-12-01T08:00:00Z',
        },
        {
          id: 'v2',
          habitId: 'h-prog',
          effectiveFrom: '2026-12-03',
          settings: {
            name: '100 Gün Şınav',
            tracking: 'quantity',
            direction: 'at_least',
            unit: 'şınav',
            target: 10,
            schedule: { type: 'daily' },
            reminderTime: null,
            paused: true,
            archivedAt: null,
          },
          createdAt: '2026-12-03T08:00:00Z',
        },
        {
          id: 'v3',
          habitId: 'h-prog',
          effectiveFrom: '2026-12-05',
          settings: {
            name: '100 Gün Şınav',
            tracking: 'quantity',
            direction: 'at_least',
            unit: 'şınav',
            target: 10,
            schedule: { type: 'daily' },
            reminderTime: null,
            paused: false,
            archivedAt: null,
          },
          createdAt: '2026-12-05T08:00:00Z',
        },
      ],
    });

    // Paused on Dec 3 and Dec 4 (2 days) -> Dec 5 is still active day 3 (not finished yet!)
    const dec5 = resolveProgressiveSummary(indHabit, [], '2026-12-05');
    expect(dec5.pausedDays).toBe(2);
    expect(dec5.isFinished).toBe(false);
    expect(dec5.dayTarget).toBe(12);

    // Group habit with late joiner on Dec 4 (start Dec 1, duration 5 -> ends on Dec 6 regardless)
    const grpHabit = makeHabit({
      groupId: 'g1',
      joinedDate: '2026-12-04',
      progression: {
        enabled: true,
        cadence: 'daily',
        step: 1,
        durationDays: 5,
        minTarget: null,
        maxTarget: null,
      },
    });
    const dec4Grp = resolveProgressiveSummary(grpHabit, [], '2026-12-04');
    expect(dec4Grp.dayTarget).toBe(13); // Group's day 4 target
    expect(dec4Grp.birikenBefore).toBe(0); // Days 1..3 did NOT accrue Biriken for late joiner!
    expect(resolveProgressiveSummary(grpHabit, [], '2026-12-06').isFinished).toBe(true);
  });
});
