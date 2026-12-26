import { useAuthStore } from '@/features/auth/authStore';
import {
  enqueueCoalescedMutation,
  listPendingMutations,
  remapHabitIdInDb,
  resetDbHandleForTests,
} from '@/features/habits/db';
import { useHabitStore } from '@/features/habits/store';
import { beforeEach, describe, expect, it, vi } from 'vitest';

describe('offline queue coalescing & conflict resolution', () => {
  beforeEach(async () => {
    resetDbHandleForTests();
    await useHabitStore.getState().clearAllLocal();
  });

  it('coalesces repeated check-in mutations and preserves the first expectedRevision', async () => {
    await enqueueCoalescedMutation({
      id: 'm1',
      kind: 'checkin',
      dedupeKey: 'checkin:h1:2026-12-25',
      payload: { habitId: 'h1', day: '2026-12-25', input: { value: 1, expectedRevision: 2 } },
      createdAt: '2026-12-25T09:00:00Z',
    });
    const count = await enqueueCoalescedMutation({
      id: 'm2',
      kind: 'checkin',
      dedupeKey: 'checkin:h1:2026-12-25',
      payload: { habitId: 'h1', day: '2026-12-25', input: { value: 2, expectedRevision: 3 } },
      createdAt: '2026-12-25T09:05:00Z',
    });

    expect(count).toBe(1);
    const list = await listPendingMutations();
    expect(list).toHaveLength(1);
    expect(list[0]?.id).toBe('m2');
    const saved = list[0]?.payload as { input: { value: number; expectedRevision?: number } };
    expect(saved.input.value).toBe(2);
    expect(saved.input.expectedRevision).toBe(2);
  });

  it('remaps offline habit UUIDs across habits, checkins, and pending mutations', async () => {
    const habit = await useHabitStore.getState().addHabit({
      name: 'Koşu',
      tracking: 'check',
      direction: 'at_least',
      unit: '',
      target: 1,
      schedule: { type: 'daily' },
    });
    await useHabitStore.getState().setCheckin(habit.id, '2026-12-25', 1);
    await enqueueCoalescedMutation({
      id: 'm-checkin',
      kind: 'checkin',
      dedupeKey: `checkin:${habit.id}:2026-12-25`,
      payload: { habitId: habit.id, day: '2026-12-25', input: { value: 1 } },
      createdAt: '2026-12-25T10:00:00Z',
    });

    await remapHabitIdInDb(habit.id, { ...habit, id: 'server-uuid-123', userId: 'u1' });
    await useHabitStore.getState().hydrate();

    expect(useHabitStore.getState().habits[0]?.id).toBe('server-uuid-123');
    expect(useHabitStore.getState().checkins[0]?.habitId).toBe('server-uuid-123');
    const pending = await listPendingMutations();
    expect(pending[0]?.dedupeKey).toBe('checkin:server-uuid-123:2026-12-25');
    expect((pending[0]?.payload as { habitId: string }).habitId).toBe('server-uuid-123');
  });

  it('clears conflict state when resolveConflictUseServer is called', async () => {
    useHabitStore.setState({
      syncConflict: {
        mutationId: 'm1',
        habitId: 'h1',
        habitName: 'Su İç',
        day: '2026-12-25',
        localValue: 2000,
        localNote: '',
        localDeleted: false,
        serverRevision: 3,
      },
    });

    await useHabitStore.getState().resolveConflictUseServer();
    expect(useHabitStore.getState().syncConflict).toBeNull();
  });

  it('rejects logout when browser is offline to prevent zombie sessions', async () => {
    const onLineSpy = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    await expect(useAuthStore.getState().logout()).rejects.toThrow(/Çevrimdışı/);
    onLineSpy.mockRestore();
  });
});
