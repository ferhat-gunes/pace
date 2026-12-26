import {
  addDays,
  daysSinceLastCheckin,
  periodStatistics,
  resolveProgressiveSummary,
  stateFor,
} from '@shared/domain';
import type { Checkin, Habit } from '@shared/schemas';
import { describe, expect, it } from 'vitest';

function makeRng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('100 users x 100 days domain invariants simulation', () => {
  it('maintains all Biriken, progressive target, at_most=0, and late-join invariants across 100x100 run', () => {
    const rand = makeRng(20261226);
    const startDate = '2026-09-01';
    const endDate = addDays(startDate, 99);

    let totalEvaluatedDays = 0;
    let birikenCapViolations = 0;
    let atMostBirikenViolations = 0;
    let atMostZeroDoneCount = 0;

    for (let u = 0; u < 100; u++) {
      const adherence = u < 20 ? 0.9 : u < 50 ? 0.72 : u < 70 ? 0.8 : u < 95 ? 0.75 : 0.42;
      const isSocial = u >= 50 && u < 70;
      const joinedDate = isSocial && u % 4 === 0 ? addDays(startDate, 10) : null;

      const userHabits: Habit[] = [
        {
          id: `u${u}-pushup`,
          userId: `u${u}`,
          groupId: isSocial ? 'g-pushup' : null,
          name: 'Şınav Challenge',
          tracking: 'quantity',
          direction: 'at_least',
          unit: 'şınav',
          target: 10,
          schedule: { type: 'daily' },
          reminderTime: null,
          startDate,
          paused: false,
          archivedAt: null,
          progression: {
            enabled: true,
            cadence: 'daily',
            step: 1,
            durationDays: isSocial ? 30 : 100,
            minTarget: null,
            maxTarget: 80,
          },
          birikenEnabled: true,
          birikenCapMult: 2,
          birikenResetAt: null,
          templateHabitId: null,
          joinedDate,
          versions: [],
          createdAt: `${startDate}T08:00:00Z`,
          updatedAt: `${startDate}T08:00:00Z`,
        },
        {
          id: `u${u}-smoke`,
          userId: `u${u}`,
          groupId: null,
          name: 'Sigara Azaltma',
          tracking: 'quantity',
          direction: 'at_most',
          unit: 'adet',
          target: 10,
          schedule: { type: 'daily' },
          reminderTime: null,
          startDate,
          paused: false,
          archivedAt: null,
          progression: {
            enabled: true,
            cadence: 'weekly',
            step: -1,
            durationDays: 84,
            minTarget: 0,
            maxTarget: null,
          },
          birikenEnabled: true, // Intentionally set true to assert domain forces 0 on at_most
          birikenCapMult: 2,
          birikenResetAt: null,
          templateHabitId: null,
          joinedDate: null,
          versions: [],
          createdAt: `${startDate}T08:00:00Z`,
          updatedAt: `${startDate}T08:00:00Z`,
        },
      ];

      const userCheckins: Checkin[] = [];
      for (let d = 0; d < 100; d++) {
        const day = addDays(startDate, d);
        for (const h of userHabits) {
          if (h.joinedDate && day < h.joinedDate) continue;
          const s = stateFor(h, day, userCheckins, 1);
          totalEvaluatedDays++;

          if (h.direction === 'at_most') {
            if (s.biriken !== 0) atMostBirikenViolations++;
            const val =
              rand() < adherence
                ? s.target === 0
                  ? 0
                  : Math.floor(rand() * (s.target + 1))
                : s.target + 2;
            userCheckins.push({
              id: `c-${h.id}-${d}`,
              userId: h.userId,
              habitId: h.id,
              habitDate: day,
              value: val,
              revision: 1,
              note: '',
              idempotencyKey: `k-${h.id}-${d}`,
              deleted: false,
              createdAt: `${day}T12:00:00Z`,
              updatedAt: `${day}T12:00:00Z`,
            });
            if (val === 0) {
              const after = stateFor(h, day, userCheckins, 1);
              if (after.status === 'done') atMostZeroDoneCount++;
            }
          } else {
            if (s.biriken > s.target * 2 + 0.01) birikenCapViolations++;
            if (rand() < adherence) {
              const val = rand() < 0.25 ? s.target + 5 : s.target;
              userCheckins.push({
                id: `c-${h.id}-${d}`,
                userId: h.userId,
                habitId: h.id,
                habitDate: day,
                value: val,
                revision: 1,
                note: '',
                idempotencyKey: `k-${h.id}-${d}`,
                deleted: false,
                createdAt: `${day}T12:00:00Z`,
                updatedAt: `${day}T12:00:00Z`,
              });
            }
          }
        }
      }

      // Verify late joiner did not accrue Biriken for pre-join days
      const pushup = userHabits[0];
      if (pushup && joinedDate) {
        const joinDaySummary = resolveProgressiveSummary(pushup, [], joinedDate, 1);
        expect(joinDaySummary.birikenBefore).toBe(0);
        expect(joinDaySummary.dayTarget).toBe(20); // day 10 target
      }

      // Verify statistics handles at_most=0 without false comeback gap
      expect(daysSinceLastCheckin(userCheckins, endDate, userHabits)).toBe(0);
      const stats = periodStatistics(userHabits, userCheckins, 'month', endDate, 1);
      expect(stats.totalCheckins).toBeGreaterThan(0);
    }

    expect(totalEvaluatedDays).toBeGreaterThan(19_000);
    expect(birikenCapViolations).toBe(0);
    expect(atMostBirikenViolations).toBe(0);
    expect(atMostZeroDoneCount).toBeGreaterThan(0);
  }, 20_000);
});
