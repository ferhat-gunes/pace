import type { Checkin, Habit } from '@shared/schemas';
import { type DBSchema, type IDBPDatabase, openDB } from 'idb';

export interface PendingMutation {
  id: string;
  kind: 'checkin' | 'habit_create' | 'habit_update' | 'habit_delete' | 'biriken_reset';
  dedupeKey?: string;
  payload: unknown;
  createdAt: string;
}

export interface PaceMeta {
  key: 'app';
  onboardingCompleted: boolean;
  weekStart: 0 | 1;
  lastSyncedAt?: string | null;
}

interface PaceDBSchema extends DBSchema {
  meta: {
    key: string;
    value: PaceMeta;
  };
  habits: {
    key: string;
    value: Habit;
  };
  checkins: {
    key: string;
    value: Checkin;
  };
  pending_mutations: {
    key: string;
    value: PendingMutation;
  };
}

const DB_NAME = 'pace';
const DB_VERSION = 1;

let dbPromise: Promise<IDBPDatabase<PaceDBSchema>> | null = null;

export function getPaceDb(): Promise<IDBPDatabase<PaceDBSchema>> {
  if (!dbPromise) {
    dbPromise = openDB<PaceDBSchema>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('meta')) {
          db.createObjectStore('meta', { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains('habits')) {
          db.createObjectStore('habits', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('checkins')) {
          db.createObjectStore('checkins', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('pending_mutations')) {
          db.createObjectStore('pending_mutations', { keyPath: 'id' });
        }
      },
    });
  }
  return dbPromise;
}

export function resetDbHandleForTests() {
  dbPromise = null;
}

export async function loadPersistedState(): Promise<{
  meta: PaceMeta;
  habits: Habit[];
  checkins: Checkin[];
  pendingCount: number;
}> {
  const db = await getPaceDb();
  const [meta, habits, checkins, pending] = await Promise.all([
    db.get('meta', 'app'),
    db.getAll('habits'),
    db.getAll('checkins'),
    db.getAll('pending_mutations'),
  ]);
  return {
    meta: meta ?? { key: 'app', onboardingCompleted: false, weekStart: 1 },
    habits,
    checkins,
    pendingCount: pending.length,
  };
}

export async function saveMeta(meta: PaceMeta): Promise<void> {
  const db = await getPaceDb();
  await db.put('meta', meta);
}

export async function putHabit(habit: Habit): Promise<void> {
  const db = await getPaceDb();
  await db.put('habits', habit);
}

export async function removeHabit(habitId: string): Promise<void> {
  const db = await getPaceDb();
  const tx = db.transaction(['habits', 'checkins'], 'readwrite');
  await tx.objectStore('habits').delete(habitId);
  const allCheckins = await tx.objectStore('checkins').getAll();
  for (const row of allCheckins) {
    if (row.habitId === habitId) {
      await tx.objectStore('checkins').delete(row.id);
    }
  }
  await tx.done;
}

export async function putCheckin(checkin: Checkin): Promise<void> {
  const db = await getPaceDb();
  await db.put('checkins', checkin);
}

export async function enqueueCoalescedMutation(mutation: PendingMutation): Promise<number> {
  const db = await getPaceDb();
  const tx = db.transaction('pending_mutations', 'readwrite');
  const store = tx.objectStore('pending_mutations');
  let nextMutation = mutation;

  if (mutation.dedupeKey) {
    const existing = await store.getAll();
    const matches = existing.filter((item) => item.dedupeKey === mutation.dedupeKey);
    if (matches.length > 0) {
      const oldest = matches.sort((a, b) => a.createdAt.localeCompare(b.createdAt))[0];

      // Preserve the original expectedRevision on repeated offline check-ins to prevent self-409
      if (mutation.kind === 'checkin' && oldest) {
        const oldP = oldest.payload as { input?: { expectedRevision?: number } };
        const newP = mutation.payload as {
          habitId: string;
          day: string;
          input: Record<string, unknown>;
        };
        nextMutation = {
          ...mutation,
          payload: {
            ...newP,
            input: {
              ...newP.input,
              expectedRevision: oldP.input?.expectedRevision,
            },
          },
        };
      }

      // Shallow-merge partial habit updates when coalescing on the same effectiveFrom
      if (mutation.kind === 'habit_update' && oldest) {
        const oldP = oldest.payload as { habitId: string; input: Record<string, unknown> };
        const newP = mutation.payload as { habitId: string; input: Record<string, unknown> };
        nextMutation = {
          ...mutation,
          payload: {
            habitId: newP.habitId,
            input: { ...oldP.input, ...newP.input },
          },
        };
      }

      for (const item of matches) {
        await store.delete(item.id);
      }
    }
  }

  await store.put(nextMutation);
  const count = await store.count();
  await tx.done;
  return count;
}

export async function remapHabitIdInDb(localId: string, serverHabit: Habit): Promise<void> {
  const db = await getPaceDb();
  const tx = db.transaction(['habits', 'checkins', 'pending_mutations'], 'readwrite');
  const hStore = tx.objectStore('habits');
  const cStore = tx.objectStore('checkins');
  const mStore = tx.objectStore('pending_mutations');

  await hStore.delete(localId);
  await hStore.put(serverHabit);

  const allCheckins = await cStore.getAll();
  for (const ck of allCheckins) {
    if (ck.habitId === localId) {
      await cStore.put({ ...ck, habitId: serverHabit.id, userId: serverHabit.userId });
    }
  }

  const allMuts = await mStore.getAll();
  for (const m of allMuts) {
    const p = m.payload as Record<string, unknown> | null;
    if (p && p.habitId === localId) {
      const nextDedupe = m.dedupeKey?.includes(localId)
        ? m.dedupeKey.replace(localId, serverHabit.id)
        : m.dedupeKey;
      await mStore.put({
        ...m,
        dedupeKey: nextDedupe,
        payload: { ...p, habitId: serverHabit.id },
      });
    }
  }

  await tx.done;
}

export async function cancelHabitMutationsInDb(habitId: string): Promise<{
  hadUnsyncedCreate: boolean;
  pendingCount: number;
}> {
  const db = await getPaceDb();
  const tx = db.transaction('pending_mutations', 'readwrite');
  const store = tx.objectStore('pending_mutations');
  const all = await store.getAll();
  let hadUnsyncedCreate = false;

  for (const m of all) {
    const p = m.payload as { localId?: string; habitId?: string } | null;
    if (m.kind === 'habit_create' && p?.localId === habitId) {
      hadUnsyncedCreate = true;
      await store.delete(m.id);
    } else if (p?.habitId === habitId) {
      await store.delete(m.id);
    }
  }

  const pendingCount = await store.count();
  await tx.done;
  return { hadUnsyncedCreate, pendingCount };
}

export async function listPendingMutations(): Promise<PendingMutation[]> {
  const db = await getPaceDb();
  const rows = await db.getAll('pending_mutations');
  return rows.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export async function removePendingMutation(id: string): Promise<number> {
  const db = await getPaceDb();
  const tx = db.transaction('pending_mutations', 'readwrite');
  await tx.objectStore('pending_mutations').delete(id);
  const count = await tx.objectStore('pending_mutations').count();
  await tx.done;
  return count;
}

export async function replaceAllData(
  habits: Habit[],
  checkins: Checkin[],
  weekStart: 0 | 1,
  options: {
    onboardingCompleted?: boolean;
    clearPending?: boolean;
    lastSyncedAt?: string | null;
  } = {},
): Promise<void> {
  const db = await getPaceDb();
  const stores = options.clearPending
    ? (['meta', 'habits', 'checkins', 'pending_mutations'] as const)
    : (['meta', 'habits', 'checkins'] as const);
  const tx = db.transaction([...stores], 'readwrite');
  const existingMeta = await tx.objectStore('meta').get('app');
  await tx.objectStore('habits').clear();
  await tx.objectStore('checkins').clear();
  if (options.clearPending) {
    await tx.objectStore('pending_mutations').clear();
  }
  for (const h of habits) await tx.objectStore('habits').put(h);
  for (const c of checkins) await tx.objectStore('checkins').put(c);
  await tx.objectStore('meta').put({
    key: 'app',
    onboardingCompleted: options.onboardingCompleted ?? true,
    weekStart,
    lastSyncedAt:
      options.lastSyncedAt !== undefined
        ? options.lastSyncedAt
        : (existingMeta?.lastSyncedAt ?? null),
  });
  await tx.done;
}
