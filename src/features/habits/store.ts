import { useAuthStore } from '@/features/auth/authStore';
import { ApiClientError, habitsApi } from '@/lib/api';
import { STARTER_PRESETS, localDateIso } from '@shared/domain';
import {
  type Checkin,
  type CreateHabitInput,
  type Habit,
  type PaceBackup,
  type UpdateHabitInput,
  createHabitSchema,
  paceBackupSchema,
} from '@shared/schemas';
import { create } from 'zustand';
import {
  enqueueCoalescedMutation,
  listPendingMutations,
  loadPersistedState,
  putCheckin,
  putHabit,
  removeHabit,
  removePendingMutation,
  replaceAllData,
  saveMeta,
} from './db';

export type SyncIndicatorState = 'idle' | 'syncing' | 'offline' | 'error';

export interface SyncConflictInfo {
  mutationId: string;
  habitId: string;
  habitName: string;
  day: string;
  localValue: number;
  serverRevision: number;
  serverValue?: number;
}

interface HabitStoreState {
  hydrated: boolean;
  onboardingCompleted: boolean;
  weekStart: 0 | 1;
  selectedDate: string;
  habits: Habit[];
  checkins: Checkin[];
  pendingCount: number;
  syncState: SyncIndicatorState;
  syncConflict: SyncConflictInfo | null;
  pendingMigrationCount: number;
  storageError: string | null;

  hydrate: () => Promise<void>;
  setSelectedDate: (day: string) => void;
  setWeekStart: (weekStart: 0 | 1) => Promise<void>;
  completeOnboarding: (presetIds: string[]) => Promise<void>;
  skipOnboarding: () => Promise<void>;
  addHabit: (input: CreateHabitInput) => Promise<Habit>;
  updateHabitRules: (habitId: string, input: UpdateHabitInput) => Promise<Habit | null>;
  togglePause: (habitId: string) => Promise<void>;
  archiveHabit: (habitId: string) => Promise<void>;
  restoreHabit: (habitId: string) => Promise<void>;
  deleteHabit: (habitId: string) => Promise<void>;
  setCheckin: (habitId: string, day: string, value: number, note?: string) => Promise<Checkin>;
  syncFromServer: () => Promise<void>;
  flushPendingQueue: () => Promise<void>;
  resolveConflictKeepLocal: () => Promise<void>;
  resolveConflictUseServer: () => Promise<void>;
  migrateGuestToCloud: () => Promise<void>;
  dismissMigrationBanner: () => void;
  exportBackup: () => PaceBackup;
  importBackup: (rawJson: string) => Promise<{ habitsCount: number; checkinsCount: number }>;
  clearAllLocal: () => Promise<void>;
}

const GUEST_USER_ID = 'guest-local';

export const useHabitStore = create<HabitStoreState>((set, get) => ({
  hydrated: false,
  onboardingCompleted: false,
  weekStart: 1,
  selectedDate: localDateIso(),
  habits: [],
  checkins: [],
  pendingCount: 0,
  syncState: typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'idle',
  syncConflict: null,
  pendingMigrationCount: 0,
  storageError: null,

  hydrate: async () => {
    try {
      const { meta, habits, checkins, pendingCount } = await loadPersistedState();
      set({
        hydrated: true,
        onboardingCompleted: meta.onboardingCompleted || habits.length > 0,
        weekStart: meta.weekStart,
        habits,
        checkins,
        pendingCount,
        storageError: null,
      });
    } catch {
      set({
        hydrated: true,
        storageError: 'Tarayıcı depolama alanı kullanılamıyor; kayıtlar bu oturumda tutulacak.',
      });
    }
  },

  setSelectedDate: (day) => set({ selectedDate: day }),

  setWeekStart: async (weekStart) => {
    const onboardingCompleted = get().onboardingCompleted;
    set({ weekStart });
    await saveMeta({ key: 'app', onboardingCompleted, weekStart }).catch(() => {});
  },

  completeOnboarding: async (presetIds) => {
    const selectedPresets = STARTER_PRESETS.filter((p) => presetIds.includes(p.id));
    for (const preset of selectedPresets) {
      await get().addHabit(preset.input);
    }
    set({ onboardingCompleted: true });
    await saveMeta({ key: 'app', onboardingCompleted: true, weekStart: get().weekStart }).catch(
      () => {},
    );
  },

  skipOnboarding: async () => {
    set({ onboardingCompleted: true });
    await saveMeta({ key: 'app', onboardingCompleted: true, weekStart: get().weekStart }).catch(
      () => {},
    );
  },

  addHabit: async (rawInput) => {
    const input = createHabitSchema.parse(rawInput);
    const now = new Date().toISOString();
    const id = crypto.randomUUID();
    const startDate = input.startDate ?? localDateIso();
    const authUser = useAuthStore.getState().user;

    const habit: Habit = {
      id,
      userId: authUser?.id ?? GUEST_USER_ID,
      groupId: input.groupId ?? null,
      name: input.name,
      tracking: input.tracking,
      direction: input.direction,
      unit: input.unit,
      target: input.target,
      schedule: input.schedule,
      reminderTime: input.reminderTime ?? null,
      startDate,
      paused: false,
      archivedAt: null,
      versions: [
        {
          id: crypto.randomUUID(),
          habitId: id,
          effectiveFrom: startDate,
          settings: {
            name: input.name,
            tracking: input.tracking,
            direction: input.direction,
            unit: input.unit,
            target: input.target,
            schedule: input.schedule,
            reminderTime: input.reminderTime ?? null,
            paused: false,
            archivedAt: null,
          },
          createdAt: now,
        },
      ],
      createdAt: now,
      updatedAt: now,
    };

    set((state) => ({
      habits: [...state.habits, habit],
      onboardingCompleted: true,
    }));
    await putHabit(habit).catch(() => {});
    await saveMeta({ key: 'app', onboardingCompleted: true, weekStart: get().weekStart }).catch(
      () => {},
    );

    if (authUser) {
      try {
        const res = await habitsApi.create(input);
        set((state) => ({
          habits: state.habits.map((h) => (h.id === id ? res.habit : h)),
        }));
        await removeHabit(id).catch(() => {});
        await putHabit(res.habit).catch(() => {});
        return res.habit;
      } catch {
        const count = await enqueueCoalescedMutation({
          id: crypto.randomUUID(),
          kind: 'habit_create',
          payload: input,
          createdAt: now,
        }).catch(() => get().pendingCount);
        set({ pendingCount: count, syncState: navigator.onLine ? 'error' : 'offline' });
      }
    }

    return habit;
  },

  updateHabitRules: async (habitId, input) => {
    const existing = get().habits.find((h) => h.id === habitId);
    if (!existing) return null;

    const now = new Date().toISOString();
    const effectiveFrom = input.effectiveFrom ?? localDateIso();

    const nextSettings = {
      name: input.name ?? existing.name,
      tracking: input.tracking ?? existing.tracking,
      direction: input.direction ?? existing.direction,
      unit: input.unit ?? existing.unit,
      target: input.target ?? existing.target,
      schedule: input.schedule ?? existing.schedule,
      reminderTime: input.reminderTime !== undefined ? input.reminderTime : existing.reminderTime,
      paused: input.paused !== undefined ? input.paused : existing.paused,
      archivedAt: input.archivedAt !== undefined ? input.archivedAt : existing.archivedAt,
    };

    const filteredVersions = existing.versions.filter((v) => v.effectiveFrom !== effectiveFrom);
    const updated: Habit = {
      ...existing,
      ...nextSettings,
      versions: [
        ...filteredVersions,
        {
          id: crypto.randomUUID(),
          habitId,
          effectiveFrom,
          settings: nextSettings,
          createdAt: now,
        },
      ].sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom)),
      updatedAt: now,
    };

    set((state) => ({
      habits: state.habits.map((h) => (h.id === habitId ? updated : h)),
    }));
    await putHabit(updated).catch(() => {});

    if (useAuthStore.getState().user) {
      habitsApi.update(habitId, { ...input, effectiveFrom }).catch(async () => {
        const count = await enqueueCoalescedMutation({
          id: crypto.randomUUID(),
          kind: 'habit_update',
          dedupeKey: `habit_update:${habitId}`,
          payload: { habitId, input: { ...input, effectiveFrom } },
          createdAt: now,
        }).catch(() => get().pendingCount);
        set({ pendingCount: count });
      });
    }

    return updated;
  },

  togglePause: async (habitId) => {
    const existing = get().habits.find((h) => h.id === habitId);
    if (!existing) return;
    await get().updateHabitRules(habitId, { paused: !existing.paused });
  },

  archiveHabit: async (habitId) => {
    await get().updateHabitRules(habitId, { archivedAt: new Date().toISOString() });
  },

  restoreHabit: async (habitId) => {
    await get().updateHabitRules(habitId, { archivedAt: null, paused: false });
  },

  deleteHabit: async (habitId) => {
    set((state) => ({
      habits: state.habits.filter((h) => h.id !== habitId),
      checkins: state.checkins.filter((c) => c.habitId !== habitId),
    }));
    await removeHabit(habitId).catch(() => {});
    if (useAuthStore.getState().user) {
      habitsApi.remove(habitId).catch(() => {});
    }
  },

  setCheckin: async (habitId, day, value, note) => {
    const now = new Date().toISOString();
    const existing = get().checkins.find((c) => c.habitId === habitId && c.habitDate === day);
    const clampedValue = Math.max(0, Math.min(1_000_000, value));
    const authUser = useAuthStore.getState().user;
    const expectedRevision = existing ? existing.revision : 0;
    const idempotencyKey = crypto.randomUUID();

    const next: Checkin = existing
      ? {
          ...existing,
          value: clampedValue,
          note: note ?? existing.note,
          revision: existing.revision + 1,
          deleted: clampedValue === 0,
          idempotencyKey,
          updatedAt: now,
        }
      : {
          id: crypto.randomUUID(),
          userId: authUser?.id ?? GUEST_USER_ID,
          habitId,
          habitDate: day,
          value: clampedValue,
          revision: 1,
          note: note ?? '',
          idempotencyKey,
          deleted: clampedValue === 0,
          createdAt: now,
          updatedAt: now,
        };

    set((state) => ({
      checkins: existing
        ? state.checkins.map((c) => (c.id === existing.id ? next : c))
        : [...state.checkins, next],
    }));
    await putCheckin(next).catch(() => {});

    if (authUser) {
      const payload = {
        habitId,
        day,
        input: {
          value: clampedValue,
          note: note ?? '',
          expectedRevision: existing ? expectedRevision : undefined,
          idempotencyKey,
          deleted: clampedValue === 0,
        },
      };

      try {
        set({ syncState: 'syncing' });
        const res = await habitsApi.upsertCheckin(habitId, day, payload.input);
        const synced: Checkin = { ...next, revision: res.revision };
        set((state) => ({
          checkins: state.checkins.map((c) => (c.id === synced.id ? synced : c)),
          syncState: 'idle',
        }));
        await putCheckin(synced).catch(() => {});
      } catch (err) {
        if (err instanceof ApiClientError && err.status === 409) {
          const details = err.details as
            | { serverRevision?: number; serverValue?: number }
            | undefined;
          const habitName = get().habits.find((h) => h.id === habitId)?.name ?? 'Alışkanlık';
          const mutId = crypto.randomUUID();
          await enqueueCoalescedMutation({
            id: mutId,
            kind: 'checkin',
            dedupeKey: `checkin:${habitId}:${day}`,
            payload,
            createdAt: now,
          }).catch(() => {});
          set({
            syncState: 'error',
            syncConflict: {
              mutationId: mutId,
              habitId,
              habitName,
              day,
              localValue: clampedValue,
              serverRevision: details?.serverRevision ?? expectedRevision + 1,
              serverValue: details?.serverValue,
            },
          });
        } else {
          const count = await enqueueCoalescedMutation({
            id: crypto.randomUUID(),
            kind: 'checkin',
            dedupeKey: `checkin:${habitId}:${day}`,
            payload,
            createdAt: now,
          }).catch(() => get().pendingCount);
          set({
            pendingCount: count,
            syncState: typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'error',
          });
        }
      }
    }

    return next;
  },

  syncFromServer: async () => {
    const authUser = useAuthStore.getState().user;
    if (!authUser) return;

    const guestHabits = get().habits.filter((h) => h.userId === GUEST_USER_ID);
    if (guestHabits.length > 0) {
      set({ pendingMigrationCount: guestHabits.length });
    }

    try {
      set({ syncState: 'syncing' });
      const data = await habitsApi.list();
      if (guestHabits.length === 0) {
        await replaceAllData(data.habits, data.checkins, authUser.weekStart);
        set({
          habits: data.habits,
          checkins: data.checkins,
          weekStart: authUser.weekStart,
          onboardingCompleted: true,
          syncState: 'idle',
        });
      } else {
        set({ syncState: 'idle' });
      }
    } catch {
      set({
        syncState: typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'error',
      });
    }
  },

  flushPendingQueue: async () => {
    const authUser = useAuthStore.getState().user;
    if (!authUser || (typeof navigator !== 'undefined' && !navigator.onLine)) return;

    const mutations = await listPendingMutations().catch(() => []);
    if (mutations.length === 0) return;

    set({ syncState: 'syncing' });
    for (const mut of mutations) {
      try {
        if (mut.kind === 'checkin') {
          const p = mut.payload as {
            habitId: string;
            day: string;
            input: Parameters<typeof habitsApi.upsertCheckin>[2];
          };
          await habitsApi.upsertCheckin(p.habitId, p.day, p.input);
        } else if (mut.kind === 'habit_create') {
          await habitsApi.create(mut.payload as CreateHabitInput);
        } else if (mut.kind === 'habit_update') {
          const p = mut.payload as { habitId: string; input: UpdateHabitInput };
          await habitsApi.update(p.habitId, p.input);
        }
        const remaining = await removePendingMutation(mut.id);
        set({ pendingCount: remaining });
      } catch (err) {
        if (err instanceof ApiClientError && err.status === 409) {
          const p = mut.payload as { habitId: string; day: string; input: { value: number } };
          const details = err.details as
            | { serverRevision?: number; serverValue?: number }
            | undefined;
          const habitName = get().habits.find((h) => h.id === p.habitId)?.name ?? 'Alışkanlık';
          set({
            syncState: 'error',
            syncConflict: {
              mutationId: mut.id,
              habitId: p.habitId,
              habitName,
              day: p.day,
              localValue: p.input.value,
              serverRevision: details?.serverRevision ?? 1,
              serverValue: details?.serverValue,
            },
          });
          return;
        }
        set({ syncState: 'error' });
        return;
      }
    }
    set({ syncState: 'idle', pendingCount: 0 });
  },

  resolveConflictKeepLocal: async () => {
    const conflict = get().syncConflict;
    if (!conflict) return;
    try {
      const res = await habitsApi.upsertCheckin(conflict.habitId, conflict.day, {
        value: conflict.localValue,
        expectedRevision: conflict.serverRevision,
        idempotencyKey: crypto.randomUUID(),
        deleted: conflict.localValue === 0,
      });
      await removePendingMutation(conflict.mutationId).catch(() => {});
      set((state) => ({
        syncConflict: null,
        syncState: 'idle',
        checkins: state.checkins.map((c) =>
          c.habitId === conflict.habitId && c.habitDate === conflict.day
            ? { ...c, revision: res.revision }
            : c,
        ),
      }));
    } catch {
      set({ syncState: 'error' });
    }
  },

  resolveConflictUseServer: async () => {
    const conflict = get().syncConflict;
    if (!conflict) return;
    await removePendingMutation(conflict.mutationId).catch(() => {});
    set({ syncConflict: null });
    await get().syncFromServer();
  },

  migrateGuestToCloud: async () => {
    const backup = get().exportBackup();
    await habitsApi.importBackup(backup);
    set({ pendingMigrationCount: 0 });
    await get().syncFromServer();
  },

  dismissMigrationBanner: () => set({ pendingMigrationCount: 0 }),

  exportBackup: () => ({
    version: 2,
    exportedAt: new Date().toISOString(),
    preferences: { weekStart: get().weekStart },
    habits: get().habits,
    checkins: get().checkins,
  }),

  importBackup: async (rawJson) => {
    const parsed = paceBackupSchema.parse(JSON.parse(rawJson));
    await replaceAllData(parsed.habits, parsed.checkins, parsed.preferences.weekStart);
    set({
      habits: parsed.habits,
      checkins: parsed.checkins,
      weekStart: parsed.preferences.weekStart,
      onboardingCompleted: true,
    });
    if (useAuthStore.getState().user) {
      await habitsApi.importBackup(parsed).catch(() => {});
    }
    return {
      habitsCount: parsed.habits.length,
      checkinsCount: parsed.checkins.length,
    };
  },

  clearAllLocal: async () => {
    await replaceAllData([], [], 1);
    set({
      habits: [],
      checkins: [],
      weekStart: 1,
      onboardingCompleted: false,
      pendingMigrationCount: 0,
      syncConflict: null,
    });
  },
}));
