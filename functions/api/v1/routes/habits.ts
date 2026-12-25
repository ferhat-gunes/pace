import { zValidator } from '@hono/zod-validator';
import { localDateIso, periodStatistics } from '@shared/domain';
import {
  type Checkin,
  type Habit,
  type HabitSchedule,
  type HabitVersion,
  createHabitSchema,
  paceBackupSchema,
  updateHabitSchema,
  upsertCheckinSchema,
} from '@shared/schemas';
import { and, eq, inArray } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/d1';
import { Hono } from 'hono';
import { checkins, groupMembers, habitVersions, habits } from '../../../db/schema';
import { requireAuth } from '../middleware';
import { type AppBindings, apiError } from '../types';

export const habitsRoutes = new Hono<AppBindings>();

function parseSchedule(type: string, daysJson: string, timesPerWeek: number | null): HabitSchedule {
  if (type === 'weekdays') {
    try {
      const days = JSON.parse(daysJson) as number[];
      return { type: 'weekdays', days: Array.isArray(days) ? days : [1] };
    } catch {
      return { type: 'weekdays', days: [1] };
    }
  }
  if (type === 'weekly_quota') {
    return { type: 'weekly_quota', timesPerWeek: timesPerWeek ?? 3 };
  }
  return { type: 'daily' };
}

async function loadUserHabitsAndCheckins(db: ReturnType<typeof drizzle>, userId: string) {
  const memberGroups = await db
    .select({ groupId: groupMembers.groupId })
    .from(groupMembers)
    .where(eq(groupMembers.userId, userId));
  const groupIds = memberGroups.map((g) => g.groupId);

  const personalRows = await db.select().from(habits).where(eq(habits.userId, userId));
  const groupHabitRows =
    groupIds.length > 0
      ? await db.select().from(habits).where(inArray(habits.groupId, groupIds))
      : [];

  const habitMap = new Map<string, (typeof personalRows)[number]>();
  for (const r of [...personalRows, ...groupHabitRows]) {
    habitMap.set(r.id, r);
  }
  const allHabitRows = [...habitMap.values()];
  const habitIds = allHabitRows.map((h) => h.id);

  const versionRows =
    habitIds.length > 0
      ? await db.select().from(habitVersions).where(inArray(habitVersions.habitId, habitIds))
      : [];

  const versionsByHabit = new Map<string, HabitVersion[]>();
  for (const v of versionRows) {
    try {
      const parsed = JSON.parse(v.settingsJson) as HabitVersion['settings'];
      const list = versionsByHabit.get(v.habitId) ?? [];
      list.push({
        id: v.id,
        habitId: v.habitId,
        effectiveFrom: v.effectiveFrom,
        settings: parsed,
        createdAt: v.createdAt,
      });
      versionsByHabit.set(v.habitId, list);
    } catch {
      // skip malformed version JSON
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
    versions: versionsByHabit.get(row.id) ?? [],
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }));

  const checkinRows = await db.select().from(checkins).where(eq(checkins.userId, userId));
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
  const db = drizzle(c.env.DB);
  const data = await loadUserHabitsAndCheckins(db, user.id);
  return c.json(data);
});

habitsRoutes.post('/', zValidator('json', createHabitSchema), async (c) => {
  const user = c.get('user');
  if (!user) return c.json(apiError('UNAUTHORIZED', 'Oturum gerekli.'), 401);
  const input = c.req.valid('json');
  const db = drizzle(c.env.DB);

  if (input.groupId) {
    const member = await db
      .select()
      .from(groupMembers)
      .where(and(eq(groupMembers.groupId, input.groupId), eq(groupMembers.userId, user.id)))
      .get();
    if (!member) {
      return c.json(apiError('FORBIDDEN', 'Bu gruba alışkanlık ekleme yetkin yok.'), 403);
    }
  }

  const now = new Date().toISOString();
  const id = crypto.randomUUID();
  const startDate = input.startDate ?? localDateIso();

  await db.insert(habits).values({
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
    createdAt: now,
    updatedAt: now,
  });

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
  };

  await db.insert(habitVersions).values({
    id: versionId,
    habitId: id,
    userId: user.id,
    effectiveFrom: startDate,
    settingsJson: JSON.stringify(settings),
    createdAt: now,
  });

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
    versions: [{ id: versionId, habitId: id, effectiveFrom: startDate, settings, createdAt: now }],
    createdAt: now,
    updatedAt: now,
  };

  return c.json({ habit }, 201);
});

habitsRoutes.patch('/:id', zValidator('json', updateHabitSchema), async (c) => {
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
  const effectiveFrom = input.effectiveFrom ?? localDateIso();
  const nextSchedule =
    input.schedule ??
    parseSchedule(existing.scheduleType, existing.scheduleDays, existing.timesPerWeek);

  const nextSettings = {
    name: input.name ?? existing.name,
    tracking: (input.tracking ?? existing.tracking) as 'check' | 'quantity',
    direction: (input.direction ?? existing.direction) as 'at_least' | 'at_most',
    unit: input.unit ?? existing.unit,
    target: input.target ?? existing.target,
    schedule: nextSchedule,
    reminderTime: input.reminderTime !== undefined ? input.reminderTime : existing.reminderTime,
    paused: input.paused !== undefined ? input.paused : Boolean(existing.paused),
    archivedAt: input.archivedAt !== undefined ? input.archivedAt : existing.archivedAt,
  };

  await db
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
      updatedAt: now,
    })
    .where(eq(habits.id, habitId));

  const existingVer = await db
    .select()
    .from(habitVersions)
    .where(and(eq(habitVersions.habitId, habitId), eq(habitVersions.effectiveFrom, effectiveFrom)))
    .get();

  if (existingVer) {
    await db
      .update(habitVersions)
      .set({ settingsJson: JSON.stringify(nextSettings) })
      .where(eq(habitVersions.id, existingVer.id));
  } else {
    await db.insert(habitVersions).values({
      id: crypto.randomUUID(),
      habitId,
      userId: user.id,
      effectiveFrom,
      settingsJson: JSON.stringify(nextSettings),
      createdAt: now,
    });
  }

  return c.json({ ok: true });
});

habitsRoutes.post('/:id/versions', zValidator('json', updateHabitSchema), async (c) => {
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
  if (!existing) return c.json(apiError('NOT_FOUND', 'Alışkanlık bulunamadı.'), 404);

  const now = new Date().toISOString();
  const effectiveFrom = input.effectiveFrom ?? localDateIso();
  const nextSchedule =
    input.schedule ??
    parseSchedule(existing.scheduleType, existing.scheduleDays, existing.timesPerWeek);
  const nextSettings = {
    name: input.name ?? existing.name,
    tracking: (input.tracking ?? existing.tracking) as 'check' | 'quantity',
    direction: (input.direction ?? existing.direction) as 'at_least' | 'at_most',
    unit: input.unit ?? existing.unit,
    target: input.target ?? existing.target,
    schedule: nextSchedule,
    reminderTime: input.reminderTime !== undefined ? input.reminderTime : existing.reminderTime,
    paused: input.paused !== undefined ? input.paused : Boolean(existing.paused),
    archivedAt: input.archivedAt !== undefined ? input.archivedAt : existing.archivedAt,
  };

  await db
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
      updatedAt: now,
    })
    .where(eq(habits.id, habitId));

  await db.insert(habitVersions).values({
    id: crypto.randomUUID(),
    habitId,
    userId: user.id,
    effectiveFrom,
    settingsJson: JSON.stringify(nextSettings),
    createdAt: now,
  });

  return c.json({ ok: true, effectiveFrom });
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

habitsRoutes.put('/:id/check-ins/:day', zValidator('json', upsertCheckinSchema), async (c) => {
  const user = c.get('user');
  if (!user) return c.json(apiError('UNAUTHORIZED', 'Oturum gerekli.'), 401);
  const habitId = c.req.param('id');
  const day = c.req.param('day');
  const body = c.req.valid('json');
  const db = drizzle(c.env.DB);
  const now = new Date().toISOString();

  const targetHabit = await db.select().from(habits).where(eq(habits.id, habitId)).get();
  if (!targetHabit) {
    return c.json(apiError('NOT_FOUND', 'Alışkanlık bulunamadı.'), 404);
  }
  if (targetHabit.userId !== user.id) {
    if (!targetHabit.groupId) {
      return c.json(apiError('FORBIDDEN', 'Bu alışkanlık için kayıt ekleme yetkin yok.'), 403);
    }
    const member = await db
      .select()
      .from(groupMembers)
      .where(and(eq(groupMembers.groupId, targetHabit.groupId), eq(groupMembers.userId, user.id)))
      .get();
    if (!member) {
      return c.json(apiError('FORBIDDEN', 'Bu grup alışkanlığı için yetkin yok.'), 403);
    }
  }

  // Check idempotency key first
  const idemRow = await db
    .select()
    .from(checkins)
    .where(and(eq(checkins.userId, user.id), eq(checkins.idempotencyKey, body.idempotencyKey)))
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
    await db
      .update(checkins)
      .set({
        value: body.value,
        note: body.note ?? existing.note,
        deleted: body.deleted ? 1 : 0,
        revision: nextRevision,
        idempotencyKey: body.idempotencyKey,
        updatedAt: now,
      })
      .where(eq(checkins.id, existing.id));
  } else {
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
    localDateIso(),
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

backupExportRoutes.post('/import', zValidator('json', paceBackupSchema), async (c) => {
  const user = c.get('user');
  if (!user) return c.json(apiError('UNAUTHORIZED', 'Oturum gerekli.'), 401);
  const backup = c.req.valid('json');
  const db = drizzle(c.env.DB);
  const now = new Date().toISOString();

  for (const h of backup.habits) {
    const existing = await db
      .select()
      .from(habits)
      .where(and(eq(habits.id, h.id), eq(habits.userId, user.id)))
      .get();
    if (!existing) {
      await db.insert(habits).values({
        id: h.id,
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
        createdAt: h.createdAt,
        updatedAt: now,
      });

      const versionsToInsert =
        h.versions.length > 0
          ? h.versions
          : [
              {
                id: crypto.randomUUID(),
                habitId: h.id,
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
                },
                createdAt: h.createdAt,
              },
            ];

      for (const ver of versionsToInsert) {
        const existingVer = await db
          .select()
          .from(habitVersions)
          .where(
            and(
              eq(habitVersions.habitId, h.id),
              eq(habitVersions.effectiveFrom, ver.effectiveFrom),
            ),
          )
          .get();
        if (!existingVer) {
          await db.insert(habitVersions).values({
            id: ver.id || crypto.randomUUID(),
            habitId: h.id,
            userId: user.id,
            effectiveFrom: ver.effectiveFrom,
            settingsJson: JSON.stringify(ver.settings),
            createdAt: ver.createdAt || now,
          });
        }
      }
    }
  }

  for (const ck of backup.checkins) {
    const existing = await db
      .select()
      .from(checkins)
      .where(
        and(
          eq(checkins.userId, user.id),
          eq(checkins.habitId, ck.habitId),
          eq(checkins.habitDate, ck.habitDate),
        ),
      )
      .get();
    if (!existing) {
      await db.insert(checkins).values({
        id: ck.id,
        userId: user.id,
        habitId: ck.habitId,
        habitDate: ck.habitDate,
        value: ck.value,
        revision: ck.revision,
        note: ck.note,
        idempotencyKey: `imp_${ck.idempotencyKey}`,
        deleted: ck.deleted ? 1 : 0,
        createdAt: ck.createdAt,
        updatedAt: now,
      });
    }
  }

  return c.json({
    ok: true,
    importedHabits: backup.habits.length,
    importedCheckins: backup.checkins.length,
  });
});
