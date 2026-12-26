import { localDateIsoForTz, periodStatistics } from '@shared/domain';
import {
  type Checkin,
  type Habit,
  type HabitProgression,
  type HabitSchedule,
  type HabitVersion,
  createHabitSchema,
  dateKeySchema,
  paceBackupSchema,
  updateHabitSchema,
  upsertCheckinSchema,
} from '@shared/schemas';
import { and, eq, gte } from 'drizzle-orm';
import type { BatchItem } from 'drizzle-orm/batch';
import { drizzle } from 'drizzle-orm/d1';
import { Hono } from 'hono';
import { z } from 'zod';
import { checkins, groupMembers, habitVersions, habits, users } from '../../../db/schema';
import { requireAuth, safeJsonParse, validateJson } from '../middleware';
import { type AppBindings, apiError } from '../types';

export const habitsRoutes = new Hono<AppBindings>();

function parseSchedule(type: string, daysJson: string, timesPerWeek: number | null): HabitSchedule {
  if (type === 'weekdays') {
    return { type: 'weekdays', days: safeJsonParse<number[]>(daysJson, [1, 2, 3, 4, 5]) };
  }
  if (type === 'weekly_quota' && timesPerWeek) {
    return { type: 'weekly_quota', timesPerWeek };
  }
  return { type: 'daily' };
}

function parseProgression(raw: string | null | undefined): HabitProgression | null {
  if (!raw) return null;
  return safeJsonParse<HabitProgression | null>(raw, null);
}

async function loadUserHabitsAndCheckins(
  db: ReturnType<typeof drizzle>,
  userId: string,
  since?: string,
) {
  const allHabitRows = await db.select().from(habits).where(eq(habits.userId, userId));
  const habitIds = allHabitRows.map((h) => h.id);

  // Batch version queries cleanly (chunked <= 80 to respect SQLite bind limits)
  const versionsByHabit = new Map<string, HabitVersion[]>();
  if (habitIds.length > 0) {
    const versionRows = await db
      .select()
      .from(habitVersions)
      .where(eq(habitVersions.userId, userId));
    for (const v of versionRows) {
      const parsed = safeJsonParse<HabitVersion['settings'] | null>(v.settingsJson, null);
      if (!parsed) continue;
      const list = versionsByHabit.get(v.habitId) ?? [];
      list.push({
        id: v.id,
        habitId: v.habitId,
        effectiveFrom: v.effectiveFrom,
        settings: parsed,
        createdAt: v.createdAt,
      });
      versionsByHabit.set(v.habitId, list);
    }
  }

  const mappedHabits: Habit[] = allHabitRows.map((row) => ({
    id: row.id,
    userId: row.userId,
    groupId: row.groupId ?? null,
    name: row.name,
    tracking: row.tracking === 'quantity' ? 'quantity' : 'check',
    direction: row.direction === 'at_most' ? 'at_most' : 'at_least',
    unit: row.unit,
    target: row.target,
    schedule: parseSchedule(row.scheduleType, row.scheduleDays, row.timesPerWeek),
    reminderTime: row.reminderTime ?? null,
    startDate: row.startDate,
    paused: Boolean(row.paused),
    archivedAt: row.archivedAt ?? null,
    progression: parseProgression(row.progressionJson),
    birikenEnabled: Boolean(row.birikenEnabled),
    birikenCapMult: row.birikenCapMult ?? 2,
    birikenResetAt: row.birikenResetAt ?? null,
    templateHabitId: row.templateHabitId ?? null,
    joinedDate: row.joinedDate ?? null,
    versions: versionsByHabit.get(row.id) ?? [],
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }));

  const checkinRows = since
    ? await db
        .select()
        .from(checkins)
        .where(and(eq(checkins.userId, userId), gte(checkins.habitDate, since)))
    : await db.select().from(checkins).where(eq(checkins.userId, userId));

  const mappedCheckins: Checkin[] = checkinRows.map((c) => ({
    id: c.id,
    userId: c.userId,
    habitId: c.habitId,
    habitDate: c.habitDate,
    value: c.value,
    revision: c.revision,
    note: c.note,
    idempotencyKey: c.idempotencyKey,
    deleted: Boolean(c.deleted),
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
  }));

  return { habits: mappedHabits, checkins: mappedCheckins };
}

habitsRoutes.use('*', requireAuth);

habitsRoutes.get('/', async (c) => {
  const user = c.get('user');
  if (!user) return c.json(apiError('UNAUTHORIZED', 'Oturum gerekli.'), 401);
  const since = c.req.query('since');
  const validSince = since && dateKeySchema.safeParse(since).success ? since : undefined;
  const db = drizzle(c.env.DB);
  const data = await loadUserHabitsAndCheckins(db, user.id, validSince);
  return c.json(data);
});

habitsRoutes.post('/', validateJson(createHabitSchema), async (c) => {
  const user = c.get('user');
  if (!user) return c.json(apiError('UNAUTHORIZED', 'Oturum gerekli.'), 401);
  const input = c.req.valid('json');
  const db = drizzle(c.env.DB);

  let otherMemberIds: string[] = [];
  if (input.groupId) {
    const members = await db
      .select({ userId: groupMembers.userId })
      .from(groupMembers)
      .where(eq(groupMembers.groupId, input.groupId));
    if (!members.some((m) => m.userId === user.id)) {
      return c.json(apiError('FORBIDDEN', 'Bu gruba alışkanlık ekleme yetkin yok.'), 403);
    }
    otherMemberIds = members.map((m) => m.userId).filter((uid) => uid !== user.id);
  }

  const now = new Date().toISOString();
  const id = crypto.randomUUID();
  const startDate = input.startDate ?? localDateIsoForTz(user.timezone);
  const birikenEnabled =
    input.tracking === 'quantity' &&
    input.direction === 'at_least' &&
    Boolean(input.birikenEnabled);
  const birikenCapMult = input.birikenCapMult ?? 2;
  const progression = input.progression ?? null;

  const versionId = crypto.randomUUID();
  const settings = {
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
  };

  const stmts = [
    db.insert(habits).values({
      id,
      userId: user.id,
      groupId: input.groupId ?? null,
      name: input.name,
      tracking: input.tracking,
      direction: input.direction,
      unit: input.unit,
      target: input.target,
      scheduleType: input.schedule.type,
      scheduleDays: input.schedule.type === 'weekdays' ? JSON.stringify(input.schedule.days) : '[]',
      timesPerWeek: input.schedule.type === 'weekly_quota' ? input.schedule.timesPerWeek : null,
      reminderTime: input.reminderTime ?? null,
      startDate,
      paused: 0,
      archivedAt: null,
      progressionJson: progression ? JSON.stringify(progression) : null,
      birikenEnabled: birikenEnabled ? 1 : 0,
      birikenCapMult,
      birikenResetAt: input.birikenResetAt ?? null,
      templateHabitId: null,
      joinedDate: null,
      createdAt: now,
      updatedAt: now,
    }),
    db.insert(habitVersions).values({
      id: versionId,
      habitId: id,
      userId: user.id,
      effectiveFrom: startDate,
      settingsJson: JSON.stringify(settings),
      createdAt: now,
    }),
  ];

  for (const memberUserId of otherMemberIds) {
    const memberHabitId = crypto.randomUUID();
    stmts.push(
      db.insert(habits).values({
        id: memberHabitId,
        userId: memberUserId,
        groupId: input.groupId ?? null,
        name: input.name,
        tracking: input.tracking,
        direction: input.direction,
        unit: input.unit,
        target: input.target,
        scheduleType: input.schedule.type,
        scheduleDays:
          input.schedule.type === 'weekdays' ? JSON.stringify(input.schedule.days) : '[]',
        timesPerWeek: input.schedule.type === 'weekly_quota' ? input.schedule.timesPerWeek : null,
        reminderTime: input.reminderTime ?? null,
        startDate,
        paused: 0,
        archivedAt: null,
        progressionJson: progression ? JSON.stringify(progression) : null,
        birikenEnabled: birikenEnabled ? 1 : 0,
        birikenCapMult,
        birikenResetAt: null,
        templateHabitId: id,
        joinedDate: startDate,
        createdAt: now,
        updatedAt: now,
      }),
      db.insert(habitVersions).values({
        id: crypto.randomUUID(),
        habitId: memberHabitId,
        userId: memberUserId,
        effectiveFrom: startDate,
        settingsJson: JSON.stringify(settings),
        createdAt: now,
      }),
    );
  }

  await db.batch(stmts as [(typeof stmts)[0], ...typeof stmts]);

  const habit: Habit = {
    id,
    userId: user.id,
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
    templateHabitId: null,
    joinedDate: null,
    versions: [{ id: versionId, habitId: id, effectiveFrom: startDate, settings, createdAt: now }],
    createdAt: now,
    updatedAt: now,
  };

  return c.json({ habit }, 201);
});

habitsRoutes.patch('/:id', validateJson(updateHabitSchema), async (c) => {
  const user = c.get('user');
  if (!user) return c.json(apiError('UNAUTHORIZED', 'Oturum gerekli.'), 401);
  const habitId = c.req.param('id');
  const input = c.req.valid('json');
  const db = drizzle(c.env.DB);

  const existing = await db
    .select()
    .from(habits)
    .where(and(eq(habits.id, habitId), eq(habits.userId, user.id)))
    .get();
  if (!existing) {
    return c.json(apiError('NOT_FOUND', 'Alışkanlık bulunamadı.'), 404);
  }

  const now = new Date().toISOString();
  const effectiveFrom = input.effectiveFrom ?? localDateIsoForTz(user.timezone);
  const nextSchedule =
    input.schedule ??
    parseSchedule(existing.scheduleType, existing.scheduleDays, existing.timesPerWeek);
  const nextProgression =
    input.progression !== undefined
      ? input.progression
      : parseProgression(existing.progressionJson);
  const nextDirection = (input.direction ?? existing.direction) as 'at_least' | 'at_most';
  const nextTracking = (input.tracking ?? existing.tracking) as 'check' | 'quantity';
  const nextTarget = input.target ?? existing.target;
  if (nextTracking === 'quantity' && nextDirection === 'at_least' && nextTarget <= 0) {
    return c.json(apiError('VALIDATION_ERROR', 'Hedef 0’dan büyük olmalıdır.'), 400);
  }

  const nextBirikenEnabled =
    nextTracking === 'quantity' &&
    nextDirection === 'at_least' &&
    (input.birikenEnabled !== undefined ? input.birikenEnabled : Boolean(existing.birikenEnabled));
  const nextBirikenCapMult = input.birikenCapMult ?? existing.birikenCapMult ?? 2;

  const nextSettings = {
    name: input.name ?? existing.name,
    tracking: nextTracking,
    direction: nextDirection,
    unit: input.unit ?? existing.unit,
    target: nextTarget,
    schedule: nextSchedule,
    reminderTime: input.reminderTime !== undefined ? input.reminderTime : existing.reminderTime,
    paused: input.paused !== undefined ? input.paused : Boolean(existing.paused),
    archivedAt: input.archivedAt !== undefined ? input.archivedAt : existing.archivedAt,
    progression: nextProgression,
    birikenEnabled: nextBirikenEnabled,
    birikenCapMult: nextBirikenCapMult,
  };

  const existingVer = await db
    .select({ id: habitVersions.id })
    .from(habitVersions)
    .where(and(eq(habitVersions.habitId, habitId), eq(habitVersions.effectiveFrom, effectiveFrom)))
    .get();

  const updateHabitStmt = db
    .update(habits)
    .set({
      name: nextSettings.name,
      tracking: nextSettings.tracking,
      direction: nextSettings.direction,
      unit: nextSettings.unit,
      target: nextSettings.target,
      scheduleType: nextSchedule.type,
      scheduleDays: nextSchedule.type === 'weekdays' ? JSON.stringify(nextSchedule.days) : '[]',
      timesPerWeek: nextSchedule.type === 'weekly_quota' ? nextSchedule.timesPerWeek : null,
      reminderTime: nextSettings.reminderTime,
      paused: nextSettings.paused ? 1 : 0,
      archivedAt: nextSettings.archivedAt,
      progressionJson: nextProgression ? JSON.stringify(nextProgression) : null,
      birikenEnabled: nextBirikenEnabled ? 1 : 0,
      birikenCapMult: nextBirikenCapMult,
      ...(input.birikenResetAt !== undefined ? { birikenResetAt: input.birikenResetAt } : {}),
      ...(input.startDate !== undefined ? { startDate: input.startDate } : {}),
      updatedAt: now,
    })
    .where(eq(habits.id, habitId));

  const versionStmt = existingVer
    ? db
        .update(habitVersions)
        .set({ settingsJson: JSON.stringify(nextSettings) })
        .where(eq(habitVersions.id, existingVer.id))
    : db.insert(habitVersions).values({
        id: crypto.randomUUID(),
        habitId,
        userId: user.id,
        effectiveFrom,
        settingsJson: JSON.stringify(nextSettings),
        createdAt: now,
      });

  await db.batch([updateHabitStmt, versionStmt]);
  return c.json({ ok: true });
});

habitsRoutes.delete('/:id', async (c) => {
  const user = c.get('user');
  if (!user) return c.json(apiError('UNAUTHORIZED', 'Oturum gerekli.'), 401);
  const habitId = c.req.param('id');
  const db = drizzle(c.env.DB);
  const existing = await db
    .select()
    .from(habits)
    .where(and(eq(habits.id, habitId), eq(habits.userId, user.id)))
    .get();
  if (!existing) return c.json(apiError('NOT_FOUND', 'Alışkanlık bulunamadı.'), 404);
  await db.delete(habits).where(eq(habits.id, habitId));
  return c.json({ ok: true });
});

const resetBirikenSchema = z.object({ resetDate: dateKeySchema.optional() }).optional();

habitsRoutes.post('/:id/biriken/reset', async (c) => {
  const user = c.get('user');
  if (!user) return c.json(apiError('UNAUTHORIZED', 'Oturum gerekli.'), 401);
  const habitId = c.req.param('id');
  const rawBody = await c.req.json().catch(() => undefined);
  const parsedBody = resetBirikenSchema.safeParse(rawBody);
  const db = drizzle(c.env.DB);
  const existing = await db
    .select()
    .from(habits)
    .where(and(eq(habits.id, habitId), eq(habits.userId, user.id)))
    .get();
  if (!existing) return c.json(apiError('NOT_FOUND', 'Alışkanlık bulunamadı.'), 404);
  const resetDate =
    parsedBody.success && parsedBody.data?.resetDate
      ? parsedBody.data.resetDate
      : localDateIsoForTz(user.timezone);
  await db
    .update(habits)
    .set({ birikenResetAt: resetDate, updatedAt: new Date().toISOString() })
    .where(eq(habits.id, habitId));
  return c.json({ ok: true, birikenResetAt: resetDate });
});

habitsRoutes.put('/:id/check-ins/:day', validateJson(upsertCheckinSchema), async (c) => {
  const user = c.get('user');
  if (!user) return c.json(apiError('UNAUTHORIZED', 'Oturum gerekli.'), 401);
  const habitId = c.req.param('id');
  const day = c.req.param('day');
  if (!dateKeySchema.safeParse(day).success) {
    return c.json(apiError('VALIDATION_ERROR', 'Tarih YYYY-AA-GG formatında olmalıdır.'), 400);
  }

  const body = c.req.valid('json');
  const db = drizzle(c.env.DB);
  const now = new Date().toISOString();

  const targetHabit = await db
    .select()
    .from(habits)
    .where(and(eq(habits.id, habitId), eq(habits.userId, user.id)))
    .get();
  if (!targetHabit) {
    return c.json(apiError('NOT_FOUND', 'Alışkanlık bulunamadı.'), 404);
  }

  const idemRow = await db
    .select()
    .from(checkins)
    .where(
      and(
        eq(checkins.userId, user.id),
        eq(checkins.habitId, habitId),
        eq(checkins.habitDate, day),
        eq(checkins.idempotencyKey, body.idempotencyKey),
      ),
    )
    .get();
  if (idemRow) {
    return c.json({ ok: true, revision: idemRow.revision, idempotent: true });
  }

  const existing = await db
    .select()
    .from(checkins)
    .where(
      and(eq(checkins.userId, user.id), eq(checkins.habitId, habitId), eq(checkins.habitDate, day)),
    )
    .get();

  if (
    existing &&
    body.expectedRevision !== undefined &&
    existing.revision !== body.expectedRevision
  ) {
    return c.json(
      apiError('CONFLICT_REVISION', 'Kayıt başka bir cihazda güncellendi.', {
        serverRevision: existing.revision,
        serverValue: existing.deleted ? 0 : existing.value,
      }),
      409,
    );
  }

  const nextRevision = existing ? existing.revision + 1 : 1;
  if (existing) {
    const res = await c.env.DB.prepare(
      `UPDATE checkins
       SET value = ?, note = ?, deleted = ?, revision = ?, idempotency_key = ?, updated_at = ?
       WHERE id = ? AND revision = ?`,
    )
      .bind(
        body.value,
        body.note ?? existing.note,
        body.deleted ? 1 : 0,
        nextRevision,
        body.idempotencyKey,
        now,
        existing.id,
        existing.revision,
      )
      .run();

    if ((res.meta?.changes ?? 0) === 0) {
      const latest = await db.select().from(checkins).where(eq(checkins.id, existing.id)).get();
      return c.json(
        apiError('CONFLICT_REVISION', 'Kayıt başka bir cihazda güncellendi.', {
          serverRevision: latest?.revision ?? existing.revision + 1,
          serverValue: latest?.deleted ? 0 : (latest?.value ?? body.value),
        }),
        409,
      );
    }
  } else {
    try {
      await db.insert(checkins).values({
        id: crypto.randomUUID(),
        userId: user.id,
        habitId,
        habitDate: day,
        value: body.value,
        revision: nextRevision,
        note: body.note ?? '',
        idempotencyKey: body.idempotencyKey,
        deleted: body.deleted ? 1 : 0,
        createdAt: now,
        updatedAt: now,
      });
    } catch {
      const latest = await db
        .select()
        .from(checkins)
        .where(
          and(
            eq(checkins.userId, user.id),
            eq(checkins.habitId, habitId),
            eq(checkins.habitDate, day),
          ),
        )
        .get();
      return c.json(
        apiError('CONFLICT_REVISION', 'Kayıt başka bir cihazda güncellendi.', {
          serverRevision: latest?.revision ?? 1,
          serverValue: latest?.deleted ? 0 : (latest?.value ?? body.value),
        }),
        409,
      );
    }
  }

  return c.json({ ok: true, revision: nextRevision });
});

export const statsRoutes = new Hono<AppBindings>();
statsRoutes.use('*', requireAuth);
statsRoutes.get('/', async (c) => {
  const user = c.get('user');
  if (!user) return c.json(apiError('UNAUTHORIZED', 'Oturum gerekli.'), 401);
  const periodParam = c.req.query('period');
  const period = periodParam === 'week' || periodParam === 'year' ? periodParam : 'month';
  const db = drizzle(c.env.DB);
  const data = await loadUserHabitsAndCheckins(db, user.id);
  const stats = periodStatistics(
    data.habits,
    data.checkins,
    period,
    localDateIsoForTz(user.timezone),
    user.weekStart,
  );
  return c.json({ period, stats });
});

export const backupExportRoutes = new Hono<AppBindings>();
backupExportRoutes.use('*', requireAuth);
backupExportRoutes.get('/export', async (c) => {
  const user = c.get('user');
  if (!user) return c.json(apiError('UNAUTHORIZED', 'Oturum gerekli.'), 401);
  const db = drizzle(c.env.DB);
  const data = await loadUserHabitsAndCheckins(db, user.id);
  return c.json({
    version: 2,
    exportedAt: new Date().toISOString(),
    preferences: { weekStart: user.weekStart },
    habits: data.habits,
    checkins: data.checkins,
  });
});

backupExportRoutes.post('/import', validateJson(paceBackupSchema), async (c) => {
  const user = c.get('user');
  if (!user) return c.json(apiError('UNAUTHORIZED', 'Oturum gerekli.'), 401);
  const backup = c.req.valid('json');
  const db = drizzle(c.env.DB);
  const now = new Date().toISOString();

  // Load caller's existing habits and checkins once (zero N+1 queries)
  const [ownedHabits, ownedCheckins] = await Promise.all([
    db
      .select({
        id: habits.id,
        name: habits.name,
        tracking: habits.tracking,
        direction: habits.direction,
        startDate: habits.startDate,
        archivedAt: habits.archivedAt,
      })
      .from(habits)
      .where(eq(habits.userId, user.id)),
    db
      .select({ habitId: checkins.habitId, habitDate: checkins.habitDate })
      .from(checkins)
      .where(eq(checkins.userId, user.id)),
  ]);
  const ownedHabitIds = new Set(ownedHabits.map((h) => h.id));
  const ownedBySignature = new Map<string, string>();
  for (const h of ownedHabits) {
    if (h.archivedAt) continue;
    const sig = `${h.name.trim().toLowerCase()}|${h.tracking}|${h.direction}|${h.startDate}`;
    if (!ownedBySignature.has(sig)) ownedBySignature.set(sig, h.id);
  }
  const existingCheckinKeys = new Set(ownedCheckins.map((ck) => `${ck.habitId}\0${ck.habitDate}`));

  // Map imported habit IDs -> fresh server UUIDs (or existing owned IDs) to prevent cross-user PK collisions & re-import duplicates
  const habitIdMap = new Map<string, string>();
  const batchStmts: BatchItem<'sqlite'>[] = [
    db
      .update(users)
      .set({ weekStart: backup.preferences.weekStart, updatedAt: now })
      .where(eq(users.id, user.id)),
  ];
  let importedHabits = 0;

  for (const h of backup.habits) {
    if (ownedHabitIds.has(h.id)) {
      habitIdMap.set(h.id, h.id);
      continue;
    }
    const sig = `${h.name.trim().toLowerCase()}|${h.tracking}|${h.direction}|${h.startDate}`;
    const existingSigId = ownedBySignature.get(sig);
    if (existingSigId) {
      habitIdMap.set(h.id, existingSigId);
      continue;
    }

    const newHabitId = crypto.randomUUID();
    habitIdMap.set(h.id, newHabitId);
    ownedBySignature.set(sig, newHabitId);
    importedHabits++;

    batchStmts.push(
      db.insert(habits).values({
        id: newHabitId,
        userId: user.id,
        groupId: null,
        name: h.name,
        tracking: h.tracking,
        direction: h.direction,
        unit: h.unit,
        target: h.target,
        scheduleType: h.schedule.type,
        scheduleDays: h.schedule.type === 'weekdays' ? JSON.stringify(h.schedule.days) : '[]',
        timesPerWeek: h.schedule.type === 'weekly_quota' ? h.schedule.timesPerWeek : null,
        reminderTime: h.reminderTime ?? null,
        startDate: h.startDate,
        paused: h.paused ? 1 : 0,
        archivedAt: h.archivedAt ?? null,
        progressionJson: h.progression ? JSON.stringify(h.progression) : null,
        birikenEnabled: h.birikenEnabled ? 1 : 0,
        birikenCapMult: h.birikenCapMult ?? 2,
        birikenResetAt: h.birikenResetAt ?? null,
        templateHabitId: null,
        joinedDate: null,
        createdAt: h.createdAt,
        updatedAt: now,
      }),
    );

    const versionsToInsert =
      h.versions.length > 0
        ? h.versions
        : [
            {
              id: crypto.randomUUID(),
              habitId: newHabitId,
              effectiveFrom: h.startDate,
              settings: {
                name: h.name,
                tracking: h.tracking,
                direction: h.direction,
                unit: h.unit,
                target: h.target,
                schedule: h.schedule,
                reminderTime: h.reminderTime ?? null,
                paused: Boolean(h.paused),
                archivedAt: h.archivedAt ?? null,
                progression: h.progression ?? null,
                birikenEnabled: Boolean(h.birikenEnabled),
                birikenCapMult: h.birikenCapMult ?? 2,
              },
              createdAt: h.createdAt,
            },
          ];

    const seenVerDates = new Set<string>();
    for (const ver of versionsToInsert) {
      if (seenVerDates.has(ver.effectiveFrom)) continue;
      seenVerDates.add(ver.effectiveFrom);
      batchStmts.push(
        db.insert(habitVersions).values({
          id: crypto.randomUUID(),
          habitId: newHabitId,
          userId: user.id,
          effectiveFrom: ver.effectiveFrom,
          settingsJson: JSON.stringify(ver.settings),
          createdAt: ver.createdAt || now,
        }),
      );
    }
  }

  let importedCheckins = 0;
  for (const ck of backup.checkins) {
    const mappedHabitId = habitIdMap.get(ck.habitId);
    if (!mappedHabitId) continue; // Reject orphaned or cross-user habit references
    const key = `${mappedHabitId}\0${ck.habitDate}`;
    if (existingCheckinKeys.has(key)) continue;
    existingCheckinKeys.add(key);
    importedCheckins++;

    batchStmts.push(
      db.insert(checkins).values({
        id: crypto.randomUUID(),
        userId: user.id,
        habitId: mappedHabitId,
        habitDate: ck.habitDate,
        value: ck.value,
        revision: ck.revision,
        note: ck.note,
        idempotencyKey: `imp_${crypto.randomUUID()}`,
        deleted: ck.deleted ? 1 : 0,
        createdAt: ck.createdAt,
        updatedAt: now,
      }),
    );
  }

  // Execute in atomic D1 chunks of 50 statements
  for (let i = 0; i < batchStmts.length; i += 50) {
    const chunk = batchStmts.slice(i, i + 50);
    if (chunk.length > 0) {
      await db.batch(chunk as [BatchItem<'sqlite'>, ...BatchItem<'sqlite'>[]]);
    }
  }

  return c.json({
    ok: true,
    importedHabits,
    importedCheckins,
  });
});
