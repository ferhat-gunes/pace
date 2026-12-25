import { resetDbHandleForTests } from '@/features/habits/db';
import { useHabitStore } from '@/features/habits/store';
import { beforeEach, describe, expect, it } from 'vitest';

describe('useHabitStore (IndexedDB local-first)', () => {
  beforeEach(async () => {
    resetDbHandleForTests();
    await useHabitStore.getState().clearAllLocal();
  });

  it('supports onboarding presets, check-ins, versioned updates, and backup round-trip', async () => {
    await useHabitStore.getState().completeOnboarding(['water']);
    expect(useHabitStore.getState().habits).toHaveLength(1);
    const habit = useHabitStore.getState().habits[0];
    if (!habit) throw new Error('Expected habit');

    await useHabitStore.getState().setCheckin(habit.id, '2026-12-25', 2000);
    expect(useHabitStore.getState().checkins).toHaveLength(1);

    await useHabitStore.getState().updateHabitRules(habit.id, { target: 2500 });
    const updated = useHabitStore.getState().habits[0];
    expect(updated?.target).toBe(2500);

    const backupJson = JSON.stringify(useHabitStore.getState().exportBackup());
    await useHabitStore.getState().clearAllLocal();
    expect(useHabitStore.getState().habits).toHaveLength(0);

    const imported = await useHabitStore.getState().importBackup(backupJson);
    expect(imported.habitsCount).toBe(1);
    expect(imported.checkinsCount).toBe(1);
    expect(useHabitStore.getState().habits[0]?.target).toBe(2500);
  });
});
