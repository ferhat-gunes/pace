import { zValidator } from '@hono/zod-validator';
import { timeHHMMSchema } from '@shared/schemas';
import { and, desc, eq, isNull } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/d1';
import { Hono } from 'hono';
import { z } from 'zod';
import { notificationPreferences, notifications, pushSubscriptions } from '../../../db/schema';
import { requireAuth } from '../middleware';
import { type AppBindings, apiError } from '../types';

export const notificationsRoutes = new Hono<AppBindings>();
notificationsRoutes.use('*', requireAuth);

notificationsRoutes.get('/', async (c) => {
  const user = c.get('user');
  if (!user) return c.json(apiError('UNAUTHORIZED', 'Oturum gerekli.'), 401);
  const db = drizzle(c.env.DB);
  const rows = await db
    .select()
    .from(notifications)
    .where(eq(notifications.userId, user.id))
    .orderBy(desc(notifications.createdAt))
    .limit(60);

  const unreadCount = rows.filter((r) => !r.readAt).length;

  return c.json({
    unreadCount,
    notifications: rows.map((r) => ({
      id: r.id,
      type: r.type,
      payload: JSON.parse(r.payloadJson || '{}') as Record<string, unknown>,
      readAt: r.readAt,
      createdAt: r.createdAt,
    })),
  });
});

notificationsRoutes.post('/read-all', async (c) => {
  const user = c.get('user');
  if (!user) return c.json(apiError('UNAUTHORIZED', 'Oturum gerekli.'), 401);
  const db = drizzle(c.env.DB);
  await db
    .update(notifications)
    .set({ readAt: new Date().toISOString() })
    .where(and(eq(notifications.userId, user.id), isNull(notifications.readAt)));
  return c.json({ ok: true });
});

notificationsRoutes.get('/preferences', async (c) => {
  const user = c.get('user');
  if (!user) return c.json(apiError('UNAUTHORIZED', 'Oturum gerekli.'), 401);
  const db = drizzle(c.env.DB);
  const row = await db
    .select()
    .from(notificationPreferences)
    .where(eq(notificationPreferences.userId, user.id))
    .get();
  return c.json({
    preferences: {
      timezone: row?.timezone ?? user.timezone,
      reminderTime: row?.reminderTime ?? '20:00',
      quietStart: row?.quietStart ?? '22:00',
      quietEnd: row?.quietEnd ?? '08:30',
      dailyEnabled: row ? Boolean(row.dailyEnabled) : true,
      socialEnabled: row ? Boolean(row.socialEnabled) : true,
    },
  });
});

const prefsSchema = z.object({
  timezone: z.string().min(2).max(60).optional(),
  reminderTime: timeHHMMSchema.optional(),
  quietStart: timeHHMMSchema.optional(),
  quietEnd: timeHHMMSchema.optional(),
  dailyEnabled: z.boolean().optional(),
  socialEnabled: z.boolean().optional(),
});

notificationsRoutes.patch('/preferences', zValidator('json', prefsSchema), async (c) => {
  const user = c.get('user');
  if (!user) return c.json(apiError('UNAUTHORIZED', 'Oturum gerekli.'), 401);
  const body = c.req.valid('json');
  const db = drizzle(c.env.DB);
  const now = new Date().toISOString();

  const existing = await db
    .select()
    .from(notificationPreferences)
    .where(eq(notificationPreferences.userId, user.id))
    .get();

  if (existing) {
    await db
      .update(notificationPreferences)
      .set({
        timezone: body.timezone ?? existing.timezone,
        reminderTime: body.reminderTime ?? existing.reminderTime,
        quietStart: body.quietStart ?? existing.quietStart,
        quietEnd: body.quietEnd ?? existing.quietEnd,
        dailyEnabled:
          body.dailyEnabled !== undefined ? (body.dailyEnabled ? 1 : 0) : existing.dailyEnabled,
        socialEnabled:
          body.socialEnabled !== undefined ? (body.socialEnabled ? 1 : 0) : existing.socialEnabled,
        updatedAt: now,
      })
      .where(eq(notificationPreferences.userId, user.id));
  } else {
    await db.insert(notificationPreferences).values({
      userId: user.id,
      timezone: body.timezone ?? user.timezone,
      reminderTime: body.reminderTime ?? '20:00',
      quietStart: body.quietStart ?? '22:00',
      quietEnd: body.quietEnd ?? '08:30',
      dailyEnabled: body.dailyEnabled === false ? 0 : 1,
      socialEnabled: body.socialEnabled === false ? 0 : 1,
      updatedAt: now,
    });
  }

  return c.json({ ok: true });
});

notificationsRoutes.get('/push/public-key', (c) => {
  return c.json({ publicKey: c.env?.VAPID_PUBLIC_KEY ?? null });
});

const pushSubSchema = z.object({
  endpoint: z.string().url(),
  keys: z.object({
    p256dh: z.string().min(1),
    auth: z.string().min(1),
  }),
});

notificationsRoutes.post('/push/subscribe', zValidator('json', pushSubSchema), async (c) => {
  const user = c.get('user');
  if (!user) return c.json(apiError('UNAUTHORIZED', 'Oturum gerekli.'), 401);
  const body = c.req.valid('json');
  const db = drizzle(c.env.DB);
  const now = new Date().toISOString();

  const existing = await db
    .select()
    .from(pushSubscriptions)
    .where(eq(pushSubscriptions.endpoint, body.endpoint))
    .get();

  if (existing) {
    await db
      .update(pushSubscriptions)
      .set({ userId: user.id, p256dh: body.keys.p256dh, auth: body.keys.auth, updatedAt: now })
      .where(eq(pushSubscriptions.id, existing.id));
  } else {
    await db.insert(pushSubscriptions).values({
      id: crypto.randomUUID(),
      userId: user.id,
      endpoint: body.endpoint,
      p256dh: body.keys.p256dh,
      auth: body.keys.auth,
      createdAt: now,
      updatedAt: now,
    });
  }

  return c.json({ ok: true });
});

const unsubSchema = z.object({ endpoint: z.string().url() });

notificationsRoutes.delete('/push/subscribe', zValidator('json', unsubSchema), async (c) => {
  const user = c.get('user');
  if (!user) return c.json(apiError('UNAUTHORIZED', 'Oturum gerekli.'), 401);
  const { endpoint } = c.req.valid('json');
  const db = drizzle(c.env.DB);
  await db
    .delete(pushSubscriptions)
    .where(and(eq(pushSubscriptions.userId, user.id), eq(pushSubscriptions.endpoint, endpoint)));
  return c.json({ ok: true });
});
