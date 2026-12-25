import type { Checkin, Habit } from '@shared/schemas';
import { type DBSchema, type IDBPDatabase, openDB } from 'idb';

export interface PendingMutation {
  id: string;
  kind: 'checkin' | 'habit_create' | 'habit_update' | 'habit_delete';
  dedupeKey?: string;
  payload: unknown;
  createdAt: string;
}

export interface PaceMeta {
  key: 'app';
  onboardingCompleted: boolean;
  weekStart: 0 | 1;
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
  if (mutation.dedupeKey) {
    const existing = await store.getAll();
    for (const item of existing) {
      if (item.dedupeKey === mutation.dedupeKey) {
        await store.delete(item.id);
      }
    }
  }
  await store.put(mutation);
  const count = await store.count();
  await tx.done;
  return count;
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
): Promise<void> {
  const db = await getPaceDb();
  const tx = db.transaction(['meta', 'habits', 'checkins'], 'readwrite');
  await tx.objectStore('habits').clear();
  await tx.objectStore('checkins').clear();
  for (const h of habits) await tx.objectStore('habits').put(h);
  for (const c of checkins) await tx.objectStore('checkins').put(c);
  await tx.objectStore('meta').put({ key: 'app', onboardingCompleted: true, weekStart });
  await tx.done;
}
