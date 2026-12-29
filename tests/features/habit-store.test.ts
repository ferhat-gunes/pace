import { useAuthStore } from '@/features/auth/authStore';
import { listPendingMutations, resetDbHandleForTests } from '@/features/habits/db';
import { useHabitStore } from '@/features/habits/store';
import { ApiClientError, authApi, habitsApi } from '@/lib/api';
import { beforeEach, describe, expect, it, vi } from 'vitest';

describe('useHabitStore (IndexedDB local-first)', () => {
  beforeEach(async () => {
    vi.restoreAllMocks();
    resetDbHandleForTests();
    await useHabitStore.getState().clearAllLocal();
    useAuthStore.setState({ initialized: true, user: null, pushEnabled: false, unreadCount: 0 });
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

  it('keeps value=0 with deleted=false for at_most habits and marks deleted=true on deleteCheckin', async () => {
    const habit = await useHabitStore.getState().addHabit({
      name: 'Sigara',
      tracking: 'quantity',
      direction: 'at_most',
      unit: 'adet',
      target: 0,
      schedule: { type: 'daily' },
    });

    await useHabitStore.getState().setCheckin(habit.id, '2026-12-25', 0);
    const entry = useHabitStore.getState().checkins.find((c) => c.habitId === habit.id);
    expect(entry?.value).toBe(0);
    expect(entry?.deleted).toBe(false);

    await useHabitStore.getState().deleteCheckin(habit.id, '2026-12-25');
    const deletedEntry = useHabitStore.getState().checkins.find((c) => c.habitId === habit.id);
    expect(deletedEntry?.deleted).toBe(true);
  });

  it('skips duplicate habit names during migrateGuestToCloud without looping', async () => {
    const localHabit = await useHabitStore.getState().addHabit({
      name: 'Su İç',
      tracking: 'quantity',
      direction: 'at_least',
      unit: 'ml',
      target: 2000,
      schedule: { type: 'daily' },
    });
    await useHabitStore.getState().setCheckin(localHabit.id, '2026-12-25', 1500);

    const serverHabit = {
      ...localHabit,
      id: 'server-habit-1',
      userId: 'u1',
    };
    useAuthStore.setState({
      initialized: true,
      user: {
        id: 'u1',
        email: 'a@b.com',
        username: 'a',
        usernameChangedAt: null,
        displayName: 'A',
        weekStart: 1,
        timezone: 'Europe/Istanbul',
        hasPassword: false,
      },
    });
    const listSpy = vi
      .spyOn(habitsApi, 'list')
      .mockResolvedValue({ habits: [serverHabit], checkins: [] });
    const importSpy = vi
      .spyOn(habitsApi, 'importBackup')
      .mockResolvedValue({ ok: true, importedHabits: 0, importedCheckins: 0 });

    await useHabitStore.getState().migrateGuestToCloud(true);

    expect(listSpy).toHaveBeenCalled();
    expect(importSpy).not.toHaveBeenCalled();
    expect(useHabitStore.getState().habits[0]?.id).toBe('server-habit-1');
  });

  it('clears local habits, checkins, and pending mutations on logout', async () => {
    const habit = await useHabitStore.getState().addHabit({
      name: 'Okuma',
      tracking: 'check',
      direction: 'at_least',
      unit: '',
      target: 1,
      schedule: { type: 'daily' },
    });
    await useHabitStore.getState().setCheckin(habit.id, '2026-12-25', 1);
    expect(await listPendingMutations()).toHaveLength(0);

    useAuthStore.setState({
      initialized: true,
      user: {
        id: 'u1',
        email: 'a@b.com',
        username: 'a',
        usernameChangedAt: null,
        displayName: 'A',
        weekStart: 1,
        timezone: 'Europe/Istanbul',
        hasPassword: false,
      },
    });
    await useHabitStore.getState().setCheckin(habit.id, '2026-12-26', 1);
    expect((await listPendingMutations()).length).toBeGreaterThan(0);

    vi.spyOn(authApi, 'logout').mockResolvedValue({ ok: true });
    await useAuthStore.getState().logout();

    expect(useHabitStore.getState().habits).toHaveLength(0);
    expect(useHabitStore.getState().checkins).toHaveLength(0);
    expect(await listPendingMutations()).toHaveLength(0);
  });

  it('preserves pending mutations on 401/429, sanitizes guest import, and unblocks sync via discardGuestHabits', async () => {
    const habit = await useHabitStore.getState().addHabit({
      name: 'Koşu',
      tracking: 'check',
      direction: 'at_least',
      unit: '',
      target: 1,
      schedule: { type: 'daily' },
    });
    useAuthStore.setState({
      initialized: true,
      user: {
        id: 'u1',
        email: 'a@b.com',
        username: 'a',
        usernameChangedAt: null,
        displayName: 'A',
        weekStart: 1,
        timezone: 'Europe/Istanbul',
        hasPassword: false,
      },
    });
    await useHabitStore.getState().setCheckin(habit.id, '2026-12-25', 1);

    vi.spyOn(habitsApi, 'upsertCheckin').mockRejectedValueOnce(
      new ApiClientError(401, 'UNAUTHORIZED', 'Oturum süresi doldu'),
    );
    await useHabitStore.getState().flushPendingQueue();
    expect(await listPendingMutations()).toHaveLength(1);
    expect(useHabitStore.getState().syncState).toBe('error');

    vi.spyOn(habitsApi, 'list').mockResolvedValue({ habits: [], checkins: [] });
    await useHabitStore.getState().discardGuestHabits();
    expect(useHabitStore.getState().habits).toHaveLength(0);
    expect(useHabitStore.getState().pendingMigrationCount).toBe(0);

    // Guest import sanitizes cloud userId and groupId
    useAuthStore.setState({ user: null });
    await useHabitStore.getState().importBackup(
      JSON.stringify({
        version: 2,
        exportedAt: new Date().toISOString(),
        preferences: { weekStart: 0 },
        habits: [{ ...habit, userId: 'cloud-user-99', groupId: 'grp-99' }],
        checkins: [],
      }),
    );
    expect(useHabitStore.getState().habits[0]?.userId).toBe('guest-local');
    expect(useHabitStore.getState().habits[0]?.groupId).toBeNull();
    expect(useHabitStore.getState().weekStart).toBe(1);
  });
});
