import {
  enqueueCoalescedMutation,
  listPendingMutations,
  resetDbHandleForTests,
} from '@/features/habits/db';
import { useHabitStore } from '@/features/habits/store';
import { beforeEach, describe, expect, it } from 'vitest';

describe('offline queue coalescing & conflict resolution', () => {
  beforeEach(async () => {
    resetDbHandleForTests();
    await useHabitStore.getState().clearAllLocal();
  });

  it('coalesces repeated check-in mutations for the same habit and day', async () => {
    await enqueueCoalescedMutation({
      id: 'm1',
      kind: 'checkin',
      dedupeKey: 'checkin:h1:2026-12-25',
      payload: { value: 1 },
      createdAt: '2026-12-25T09:00:00Z',
    });
    const count = await enqueueCoalescedMutation({
      id: 'm2',
      kind: 'checkin',
      dedupeKey: 'checkin:h1:2026-12-25',
      payload: { value: 2 },
      createdAt: '2026-12-25T09:05:00Z',
    });

    expect(count).toBe(1);
    const list = await listPendingMutations();
    expect(list).toHaveLength(1);
    expect(list[0]?.id).toBe('m2');
  });

  it('clears conflict state when resolveConflictUseServer is called', async () => {
    useHabitStore.setState({
      syncConflict: {
        mutationId: 'm1',
        habitId: 'h1',
        habitName: 'Su İç',
        day: '2026-12-25',
        localValue: 2000,
        serverRevision: 3,
      },
    });

    await useHabitStore.getState().resolveConflictUseServer();
    expect(useHabitStore.getState().syncConflict).toBeNull();
  });
});
