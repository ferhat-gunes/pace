import { useAuthStore } from '@/features/auth/authStore';
import { ApiClientError, habitsApi } from '@/lib/api';
import { STARTER_PRESETS, localDateIso, settingsAt } from '@shared/domain';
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
  cancelHabitMutationsInDb,
  enqueueCoalescedMutation,
  listPendingMutations,
  loadPersistedState,
  putCheckin,
  putHabit,
  remapHabitIdInDb,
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
  localNote: string;
  localDeleted: boolean;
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
  lastSyncedAt: string | null;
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
  resetBiriken: (habitId: string) => Promise<void>;
  deleteHabit: (habitId: string) => Promise<void>;
  setCheckin: (
    habitId: string,
    day: string,
    value: number,
    note?: string,
    explicitDeleted?: boolean,
  ) => Promise<Checkin>;
  deleteCheckin: (habitId: string, day: string) => Promise<Checkin>;
  syncFromServer: (options?: { forceReplace?: boolean }) => Promise<void>;
  flushPendingQueue: () => Promise<void>;
  resolveConflictKeepLocal: () => Promise<void>;
  resolveConflictUseServer: () => Promise<void>;
  migrateGuestToCloud: (skipDuplicateNames?: boolean) => Promise<void>;
  discardGuestHabits: () => Promise<void>;
  refreshCacheFromServer: () => Promise<void>;
  dismissMigrationBanner: () => void;
  exportBackup: () => PaceBackup;
  importBackup: (rawJson: string) => Promise<{ habitsCount: number; checkinsCount: number }>;
  clearAllLocal: () => Promise<void>;
}

const GUEST_USER_ID = 'guest-local';

let hydrateInFlight: Promise<void> | null = null;
let flushInFlight: Promise<void> | null = null;

export const useHabitStore = create<HabitStoreState>((set, get) => ({
  hydrated: false,
  onboardingCompleted: false,
  weekStart: 1,
  selectedDate: localDateIso(),
  habits: [],
  checkins: [],
  pendingCount: 0,
  lastSyncedAt: null,
  syncState: typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'idle',
  syncConflict: null,
  pendingMigrationCount: 0,
  storageError: null,

  hydrate: async () => {
    if (get().hydrated) return;
    if (hydrateInFlight) return hydrateInFlight;
    hydrateInFlight = (async () => {
      try {
        const { meta, habits, checkins, pendingCount } = await loadPersistedState();
        set({
          hydrated: true,
          onboardingCompleted: meta.onboardingCompleted || habits.length > 0,
          weekStart: meta.weekStart,
          lastSyncedAt: meta.lastSyncedAt ?? null,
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
      } finally {
        hydrateInFlight = null;
      }
    })();
    return hydrateInFlight;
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

    const birikenEnabled =
      input.tracking === 'quantity' &&
      input.direction === 'at_least' &&
      Boolean(input.birikenEnabled);
    const birikenCapMult = input.birikenCapMult ?? 2;
    const progression = input.progression ?? null;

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
      progression,
      birikenEnabled,
      birikenCapMult,
      birikenResetAt: input.birikenResetAt ?? null,
      templateHabitId: input.templateHabitId ?? null,
      joinedDate: input.joinedDate ?? null,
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
            progression,
            birikenEnabled,
            birikenCapMult,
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
          checkins: state.checkins.map((c) =>
            c.habitId === id ? { ...c, habitId: res.habit.id, userId: res.habit.userId } : c,
          ),
        }));
        await remapHabitIdInDb(id, res.habit).catch(() => {});
        return res.habit;
      } catch {
        const count = await enqueueCoalescedMutation({
          id: crypto.randomUUID(),
          kind: 'habit_create',
          payload: { localId: id, input },
          createdAt: now,
        }).catch(() => get().pendingCount);
        set({
          pendingCount: count,
          syncState: typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'error',
        });
      }
    }

    return habit;
  },

  updateHabitRules: async (habitId, input) => {
    const existing = get().habits.find((h) => h.id === habitId);
    if (!existing) return null;

    const now = new Date().toISOString();
    const effectiveFrom = input.effectiveFrom ?? localDateIso();

    const nextDirection = input.direction ?? existing.direction;
    const nextTracking = input.tracking ?? existing.tracking;
    const nextProgression =
      input.progression !== undefined ? input.progression : (existing.progression ?? null);
    const nextBirikenEnabled =
      nextTracking === 'quantity' &&
      nextDirection === 'at_least' &&
      (input.birikenEnabled !== undefined
        ? input.birikenEnabled
        : Boolean(existing.birikenEnabled));
    const nextBirikenCapMult = input.birikenCapMult ?? existing.birikenCapMult ?? 2;

    const nextSettings = {
      name: input.name ?? existing.name,
      tracking: nextTracking,
      direction: nextDirection,
      unit: input.unit ?? existing.unit,
      target: input.target ?? existing.target,
      schedule: input.schedule ?? existing.schedule,
      reminderTime: input.reminderTime !== undefined ? input.reminderTime : existing.reminderTime,
      paused: input.paused !== undefined ? input.paused : existing.paused,
      archivedAt: input.archivedAt !== undefined ? input.archivedAt : existing.archivedAt,
      progression: nextProgression,
      birikenEnabled: nextBirikenEnabled,
      birikenCapMult: nextBirikenCapMult,
    };

    const filteredVersions = existing.versions.filter((v) => v.effectiveFrom !== effectiveFrom);
    const updated: Habit = {
      ...existing,
      ...nextSettings,
      ...(input.birikenResetAt !== undefined ? { birikenResetAt: input.birikenResetAt } : {}),
      ...(input.startDate !== undefined ? { startDate: input.startDate } : {}),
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
          dedupeKey: `habit_update:${habitId}:${effectiveFrom}`,
          payload: { habitId, input: { ...input, effectiveFrom } },
          createdAt: now,
        }).catch(() => get().pendingCount);
        set({
          pendingCount: count,
          syncState: typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'error',
        });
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

  resetBiriken: async (habitId) => {
    const existing = get().habits.find((h) => h.id === habitId);
    if (!existing) return;
    const resetDate = localDateIso();
    const now = new Date().toISOString();
    const updated: Habit = {
      ...existing,
      birikenResetAt: resetDate,
      updatedAt: now,
    };
    set((state) => ({
      habits: state.habits.map((h) => (h.id === habitId ? updated : h)),
    }));
    await putHabit(updated).catch(() => {});
    if (useAuthStore.getState().user) {
      await habitsApi.resetBiriken(habitId, resetDate).catch(async () => {
        const count = await enqueueCoalescedMutation({
          id: crypto.randomUUID(),
          kind: 'biriken_reset',
          dedupeKey: `biriken_reset:${habitId}`,
          payload: { habitId, resetDate },
          createdAt: now,
        }).catch(() => get().pendingCount);
        set({
          pendingCount: count,
          syncState: typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'error',
        });
      });
    }
  },

  deleteHabit: async (habitId) => {
    const now = new Date().toISOString();
    set((state) => ({
      habits: state.habits.filter((h) => h.id !== habitId),
      checkins: state.checkins.filter((c) => c.habitId !== habitId),
    }));
    await removeHabit(habitId).catch(() => {});
    const { hadUnsyncedCreate, pendingCount } = await cancelHabitMutationsInDb(habitId).catch(
      () => ({ hadUnsyncedCreate: false, pendingCount: get().pendingCount }),
    );
    set({ pendingCount });

    if (useAuthStore.getState().user && !hadUnsyncedCreate) {
      habitsApi.remove(habitId).catch(async () => {
        const count = await enqueueCoalescedMutation({
          id: crypto.randomUUID(),
          kind: 'habit_delete',
          dedupeKey: `habit_delete:${habitId}`,
          payload: { habitId },
          createdAt: now,
        }).catch(() => get().pendingCount);
        set({
          pendingCount: count,
          syncState: typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'error',
        });
      });
    }
  },

  setCheckin: async (habitId, day, value, note, explicitDeleted) => {
    const now = new Date().toISOString();
    const existing = get().checkins.find((c) => c.habitId === habitId && c.habitDate === day);
    const habit = get().habits.find((h) => h.id === habitId);
    const direction = habit ? settingsAt(habit, day).direction : 'at_least';

    const clampedValue = Math.max(0, Math.min(1_000_000, value));
    const isDeleted =
      explicitDeleted !== undefined
        ? explicitDeleted
        : direction !== 'at_most' && clampedValue === 0;
    const authUser = useAuthStore.getState().user;
    const expectedRevision = existing ? existing.revision : 0;
    const idempotencyKey = crypto.randomUUID();

    const next: Checkin = existing
      ? {
          ...existing,
          value: clampedValue,
          note: note ?? existing.note,
          revision: existing.revision + 1,
          deleted: isDeleted,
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
          deleted: isDeleted,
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
          note: note ?? existing?.note ?? '',
          expectedRevision: existing ? expectedRevision : undefined,
          idempotencyKey,
          deleted: isDeleted,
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
          const habitName = habit?.name ?? 'Alışkanlık';
          const mutId = crypto.randomUUID();
          const count = await enqueueCoalescedMutation({
            id: mutId,
            kind: 'checkin',
            dedupeKey: `checkin:${habitId}:${day}`,
            payload,
            createdAt: now,
          }).catch(() => get().pendingCount);
          set({
            pendingCount: count,
            syncState: 'error',
            syncConflict: {
              mutationId: mutId,
              habitId,
              habitName,
              day,
              localValue: clampedValue,
              localNote: payload.input.note,
              localDeleted: isDeleted,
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

  deleteCheckin: async (habitId, day) => {
    return get().setCheckin(habitId, day, 0, undefined, true);
  },

  syncFromServer: async (options = {}) => {
    await get().hydrate();
    const authUser = useAuthStore.getState().user;
    if (!authUser) return;

    if (!options.forceReplace) {
      await get().flushPendingQueue();
      if (get().pendingCount > 0 || get().syncConflict) {
        return;
      }
    }

    const guestHabits = options.forceReplace
      ? []
      : get().habits.filter((h) => h.userId === GUEST_USER_ID);
    if (guestHabits.length > 0) {
      set({ pendingMigrationCount: guestHabits.length });
      return;
    }

    try {
      set({ syncState: 'syncing' });
      const data = await habitsApi.list();
      const syncedAt = new Date().toISOString();
      await replaceAllData(data.habits, data.checkins, authUser.weekStart, {
        onboardingCompleted: true,
        clearPending: options.forceReplace,
        lastSyncedAt: syncedAt,
      });
      set({
        habits: data.habits,
        checkins: data.checkins,
        weekStart: authUser.weekStart,
        lastSyncedAt: syncedAt,
        onboardingCompleted: true,
        pendingMigrationCount: 0,
        ...(options.forceReplace ? { pendingCount: 0 } : {}),
        syncState: 'idle',
      });
    } catch {
      set({
        syncState: typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'error',
      });
    }
  },

  flushPendingQueue: async () => {
    if (flushInFlight) return flushInFlight;
    flushInFlight = (async () => {
      const authUser = useAuthStore.getState().user;
      if (!authUser || (typeof navigator !== 'undefined' && !navigator.onLine)) return;

      const mutations = await listPendingMutations().catch(() => []);
      if (mutations.length === 0) return;

      set({ syncState: 'syncing' });
      for (const mut of mutations) {
        // Re-fetch latest mutation in case an earlier habit_create remapped habitId
        const latestList = await listPendingMutations().catch(() => []);
        const currentMut = latestList.find((m) => m.id === mut.id) ?? mut;

        try {
          if (currentMut.kind === 'checkin') {
            const p = currentMut.payload as {
              habitId: string;
              day: string;
              input: Parameters<typeof habitsApi.upsertCheckin>[2];
            };
            const res = await habitsApi.upsertCheckin(p.habitId, p.day, p.input);
            const existing = get().checkins.find(
              (c) => c.habitId === p.habitId && c.habitDate === p.day,
            );
            if (existing) {
              const synced = { ...existing, revision: res.revision };
              set((state) => ({
                checkins: state.checkins.map((c) => (c.id === synced.id ? synced : c)),
              }));
              await putCheckin(synced).catch(() => {});
            }
          } else if (currentMut.kind === 'habit_create') {
            const rawPayload = currentMut.payload as
              | { localId: string; input: CreateHabitInput }
              | CreateHabitInput;
            const localId = 'localId' in rawPayload ? rawPayload.localId : undefined;
            const input = 'localId' in rawPayload ? rawPayload.input : rawPayload;
            const res = await habitsApi.create(input);
            if (localId) {
              set((state) => ({
                habits: state.habits.map((h) => (h.id === localId ? res.habit : h)),
                checkins: state.checkins.map((c) =>
                  c.habitId === localId
                    ? { ...c, habitId: res.habit.id, userId: res.habit.userId }
                    : c,
                ),
              }));
              await remapHabitIdInDb(localId, res.habit).catch(() => {});
            }
          } else if (currentMut.kind === 'habit_update') {
            const p = currentMut.payload as { habitId: string; input: UpdateHabitInput };
            await habitsApi.update(p.habitId, p.input);
          } else if (currentMut.kind === 'habit_delete') {
            const p = currentMut.payload as { habitId: string };
            await habitsApi.remove(p.habitId);
          } else if (currentMut.kind === 'biriken_reset') {
            const p = currentMut.payload as { habitId: string; resetDate: string };
            await habitsApi.resetBiriken(p.habitId, p.resetDate);
          }

          const remaining = await removePendingMutation(currentMut.id);
          set({ pendingCount: remaining });
        } catch (err) {
          if (err instanceof ApiClientError && err.status === 409) {
            const p = currentMut.payload as {
              habitId: string;
              day: string;
              input: { value: number; note?: string; deleted?: boolean };
            };
            const details = err.details as
              | { serverRevision?: number; serverValue?: number }
              | undefined;
            const habitName = get().habits.find((h) => h.id === p.habitId)?.name ?? 'Alışkanlık';
            set({
              syncState: 'error',
              syncConflict: {
                mutationId: currentMut.id,
                habitId: p.habitId,
                habitName,
                day: p.day,
                localValue: p.input.value,
                localNote: p.input.note ?? '',
                localDeleted: Boolean(p.input.deleted),
                serverRevision: details?.serverRevision ?? 1,
                serverValue: details?.serverValue,
              },
            });
            return;
          }
          // Drop unrecoverable 4xx client errors (400/403/404) but preserve 401 (expired session), 408, and 429 (rate limit)
          if (
            err instanceof ApiClientError &&
            err.status >= 400 &&
            err.status < 500 &&
            err.status !== 401 &&
            err.status !== 408 &&
            err.status !== 429
          ) {
            const remaining = await removePendingMutation(currentMut.id).catch(() => 0);
            set({ pendingCount: remaining });
            continue;
          }
          set({
            syncState: typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'error',
          });
          return;
        }
      }
      const syncedAt = new Date().toISOString();
      await saveMeta({
        key: 'app',
        onboardingCompleted: get().onboardingCompleted,
        weekStart: get().weekStart,
        lastSyncedAt: syncedAt,
      }).catch(() => {});
      set({ syncState: 'idle', pendingCount: 0, lastSyncedAt: syncedAt });
    })();

    try {
      await flushInFlight;
    } finally {
      flushInFlight = null;
    }
  },

  resolveConflictKeepLocal: async () => {
    const conflict = get().syncConflict;
    if (!conflict) return;
    try {
      const res = await habitsApi.upsertCheckin(conflict.habitId, conflict.day, {
        value: conflict.localValue,
        note: conflict.localNote,
        expectedRevision: conflict.serverRevision,
        idempotencyKey: crypto.randomUUID(),
        deleted: conflict.localDeleted,
      });
      const remaining = await removePendingMutation(conflict.mutationId).catch(
        () => get().pendingCount,
      );
      let updatedCheckin: Checkin | null = null;
      set((state) => ({
        syncConflict: null,
        syncState: 'idle',
        pendingCount: remaining,
        checkins: state.checkins.map((c) => {
          if (c.habitId === conflict.habitId && c.habitDate === conflict.day) {
            updatedCheckin = { ...c, revision: res.revision };
            return updatedCheckin;
          }
          return c;
        }),
      }));
      if (updatedCheckin) {
        await putCheckin(updatedCheckin).catch(() => {});
      }
      await get().flushPendingQueue();
    } catch {
      set({ syncState: 'error' });
    }
  },

  resolveConflictUseServer: async () => {
    const conflict = get().syncConflict;
    if (!conflict) return;
    const remaining = await removePendingMutation(conflict.mutationId).catch(
      () => get().pendingCount,
    );
    set({ syncConflict: null, pendingCount: remaining });
    try {
      const data = await habitsApi.list();
      const serverCheckin = data.checkins.find(
        (c) => c.habitId === conflict.habitId && c.habitDate === conflict.day,
      );
      set((state) => ({
        checkins: serverCheckin
          ? state.checkins.map((c) =>
              c.habitId === conflict.habitId && c.habitDate === conflict.day ? serverCheckin : c,
            )
          : state.checkins.filter(
              (c) => !(c.habitId === conflict.habitId && c.habitDate === conflict.day),
            ),
      }));
      if (serverCheckin) {
        await putCheckin(serverCheckin).catch(() => {});
      }
    } catch {
      // ignore if offline
    }
    await get().flushPendingQueue();
  },

  migrateGuestToCloud: async (skipDuplicateNames = false) => {
    const backup = get().exportBackup();
    const localState = await loadPersistedState();
    let habitsToImport = localState.habits.filter((h) => h.userId === GUEST_USER_ID);
    if (habitsToImport.length === 0) habitsToImport = backup.habits;

    if (skipDuplicateNames) {
      const server = await habitsApi.list();
      const serverNames = new Set(server.habits.map((h) => h.name.trim().toLowerCase()));
      habitsToImport = habitsToImport.filter((h) => !serverNames.has(h.name.trim().toLowerCase()));
    }

    const allowedIds = new Set(habitsToImport.map((h) => h.id));
    const checkinsToImport = localState.checkins.filter((c) => allowedIds.has(c.habitId));

    if (habitsToImport.length > 0) {
      await habitsApi.importBackup({
        ...backup,
        habits: habitsToImport,
        checkins: checkinsToImport,
      });
    }
    set({ pendingMigrationCount: 0 });
    await get().syncFromServer({ forceReplace: true });
  },

  discardGuestHabits: async () => {
    const guestIds = new Set(
      get()
        .habits.filter((h) => h.userId === GUEST_USER_ID)
        .map((h) => h.id),
    );
    for (const id of guestIds) {
      await removeHabit(id).catch(() => {});
    }
    set((state) => ({
      habits: state.habits.filter((h) => h.userId !== GUEST_USER_ID),
      checkins: state.checkins.filter((c) => !guestIds.has(c.habitId)),
      pendingMigrationCount: 0,
    }));
    await get().syncFromServer({ forceReplace: true });
  },

  refreshCacheFromServer: async () => {
    await get().syncFromServer({ forceReplace: true });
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
    const authUser = useAuthStore.getState().user;
    if (authUser) {
      await get().flushPendingQueue();
      const res = await habitsApi.importBackup(parsed);
      useAuthStore.getState().setUser({ ...authUser, weekStart: parsed.preferences.weekStart });
      await get().syncFromServer({ forceReplace: true });
      return {
        habitsCount: res.importedHabits,
        checkinsCount: res.importedCheckins,
      };
    }

    const sanitizedHabits: Habit[] = parsed.habits.map((h) => ({
      ...h,
      userId: GUEST_USER_ID,
      groupId: null,
      templateHabitId: null,
      joinedDate: null,
    }));
    const sanitizedCheckins: Checkin[] = parsed.checkins.map((c) => ({
      ...c,
      userId: GUEST_USER_ID,
    }));

    await replaceAllData(sanitizedHabits, sanitizedCheckins, parsed.preferences.weekStart, {
      onboardingCompleted: true,
      clearPending: true,
      lastSyncedAt: null,
    });
    set({
      habits: sanitizedHabits,
      checkins: sanitizedCheckins,
      weekStart: parsed.preferences.weekStart,
      onboardingCompleted: true,
      pendingCount: 0,
      lastSyncedAt: null,
    });
    return {
      habitsCount: sanitizedHabits.length,
      checkinsCount: sanitizedCheckins.length,
    };
  },

  clearAllLocal: async () => {
    await replaceAllData([], [], 1, {
      onboardingCompleted: false,
      clearPending: true,
      lastSyncedAt: null,
    });
    set({
      habits: [],
      checkins: [],
      weekStart: 1,
      lastSyncedAt: null,
      onboardingCompleted: false,
      pendingCount: 0,
      pendingMigrationCount: 0,
      syncConflict: null,
      syncState: 'idle',
    });
  },
}));
