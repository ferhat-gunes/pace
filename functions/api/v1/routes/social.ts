import { localDateIsoForTz, weekDaysIso } from '@shared/domain';
import {
  createGroupSchema,
  createInviteSchema,
  privacySettingsSchema,
  reactionSchema,
  usernameSchema,
} from '@shared/schemas';
import { and, count, eq, inArray, or, sql } from 'drizzle-orm';
import type { BatchItem } from 'drizzle-orm/batch';
import { drizzle } from 'drizzle-orm/d1';
import { Hono } from 'hono';
import { z } from 'zod';
import {
  checkins,
  friendships,
  groupMembers,
  groupReactions,
  groups,
  habitVersions,
  habits,
  invites,
  notificationPreferences,
  notifications,
  userPrivacySettings,
  users,
} from '../../../db/schema';
import { randomTokenHex, requireAuth, safeJsonParse, validateJson } from '../middleware';
import { type AppBindings, apiError } from '../types';

export const socialRoutes = new Hono<AppBindings>();

const updateProfileSchema = z.object({
  displayName: z.string().trim().max(40).optional(),
  username: usernameSchema.optional(),
  weekStart: z.union([z.literal(0), z.literal(1)]).optional(),
  timezone: z.string().min(2).max(60).optional(),
});

async function isBlockedBetween(
  db: ReturnType<typeof drizzle>,
  userA: string,
  userB: string,
): Promise<boolean> {
  const rows = await db
    .select({
      userId: userPrivacySettings.userId,
      blockedJson: userPrivacySettings.blockedUserIdsJson,
    })
    .from(userPrivacySettings)
    .where(inArray(userPrivacySettings.userId, [userA, userB]));
  for (const r of rows) {
    const blocked = safeJsonParse<string[]>(r.blockedJson, []);
    if (r.userId === userA && blocked.includes(userB)) return true;
    if (r.userId === userB && blocked.includes(userA)) return true;
  }
  return false;
}

socialRoutes.patch('/profile', requireAuth, validateJson(updateProfileSchema), async (c) => {
  const user = c.get('user');
  if (!user) return c.json(apiError('UNAUTHORIZED', 'Oturum gerekli.'), 401);
  const body = c.req.valid('json');
  const db = drizzle(c.env.DB);

  let usernameChangedAt = user.usernameChangedAt;
  if (body.username && body.username !== user.username) {
    if (user.usernameChangedAt) {
      return c.json(
        apiError('USERNAME_LOCKED', 'Kullanıcı adını yalnızca 1 kez değiştirebilirsin.'),
        409,
      );
    }
    const taken = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.username, body.username))
      .get();
    if (taken && taken.id !== user.id) {
      return c.json(apiError('USERNAME_TAKEN', 'Bu kullanıcı adı zaten alınmış.'), 409);
    }
  }

  if (body.timezone) {
    try {
      new Intl.DateTimeFormat('en-US', { timeZone: body.timezone });
    } catch {
      return c.json(apiError('VALIDATION_ERROR', 'Geçersiz saat dilimi.'), 400);
    }
  }

  const now = new Date().toISOString();
  if (body.username && body.username !== user.username) {
    usernameChangedAt = now;
  }

  try {
    const stmts: BatchItem<'sqlite'>[] = [
      db
        .update(users)
        .set({
          displayName: body.displayName ?? user.displayName,
          username: body.username ?? user.username,
          usernameChangedAt,
          weekStart: body.weekStart ?? user.weekStart,
          timezone: body.timezone ?? user.timezone,
          updatedAt: now,
        })
        .where(eq(users.id, user.id)),
    ];
    if (body.timezone && body.timezone !== user.timezone) {
      stmts.push(
        db
          .update(notificationPreferences)
          .set({ timezone: body.timezone, updatedAt: now })
          .where(eq(notificationPreferences.userId, user.id)),
      );
    }
    await db.batch(stmts as [BatchItem<'sqlite'>, ...BatchItem<'sqlite'>[]]);
  } catch (err) {
    if (String(err).includes('UNIQUE')) {
      return c.json(apiError('USERNAME_TAKEN', 'Bu kullanıcı adı zaten alınmış.'), 409);
    }
    throw err;
  }

  return c.json({
    user: {
      ...user,
      displayName: body.displayName ?? user.displayName,
      username: body.username ?? user.username,
      usernameChangedAt,
      weekStart: body.weekStart ?? user.weekStart,
      timezone: body.timezone ?? user.timezone,
    },
  });
});

socialRoutes.get('/privacy', requireAuth, async (c) => {
  const user = c.get('user');
  if (!user) return c.json(apiError('UNAUTHORIZED', 'Oturum gerekli.'), 401);
  const db = drizzle(c.env.DB);
  const row = await db
    .select()
    .from(userPrivacySettings)
    .where(eq(userPrivacySettings.userId, user.id))
    .get();
  const blockedIds = safeJsonParse<string[]>(row?.blockedUserIdsJson, []);
  const blockedUserRows =
    blockedIds.length > 0
      ? await db
          .select({ id: users.id, username: users.username, displayName: users.displayName })
          .from(users)
          .where(inArray(users.id, blockedIds))
      : [];
  const blockedById = new Map(blockedUserRows.map((u) => [u.id, u]));
  const blockedUsers = blockedIds.map((id) => {
    const u = blockedById.get(id);
    return {
      id,
      username: u?.username ?? null,
      displayName: u?.displayName ?? '',
    };
  });

  return c.json({
    profileVisibility: (row?.profileVisibility ?? 'friends') as 'friends' | 'private',
    allowFriendRequests: (row?.allowFriendRequests ?? 'everyone') as 'everyone' | 'nobody',
    allowGroupInvites: (row?.allowGroupInvites ?? 'everyone') as 'everyone' | 'friends' | 'nobody',
    blockedUserIds: blockedIds,
    blockedUsers,
  });
});

socialRoutes.patch('/privacy', requireAuth, validateJson(privacySettingsSchema), async (c) => {
  const user = c.get('user');
  if (!user) return c.json(apiError('UNAUTHORIZED', 'Oturum gerekli.'), 401);
  const body = c.req.valid('json');
  const db = drizzle(c.env.DB);
  const now = new Date().toISOString();

  const existing = await db
    .select({ userId: userPrivacySettings.userId })
    .from(userPrivacySettings)
    .where(eq(userPrivacySettings.userId, user.id))
    .get();

  if (existing) {
    await db
      .update(userPrivacySettings)
      .set({ ...body, updatedAt: now })
      .where(eq(userPrivacySettings.userId, user.id));
  } else {
    await db.insert(userPrivacySettings).values({
      userId: user.id,
      ...body,
      blockedUserIdsJson: '[]',
      updatedAt: now,
    });
  }

  return c.json({ ok: true });
});

socialRoutes.post('/privacy/block/:userId', requireAuth, async (c) => {
  const user = c.get('user');
  if (!user) return c.json(apiError('UNAUTHORIZED', 'Oturum gerekli.'), 401);
  const targetId = c.req.param('userId');
  if (targetId === user.id) {
    return c.json(apiError('BAD_REQUEST', 'Kendini engelleyemezsin.'), 400);
  }
  const db = drizzle(c.env.DB);
  const row = await db
    .select()
    .from(userPrivacySettings)
    .where(eq(userPrivacySettings.userId, user.id))
    .get();
  const list = safeJsonParse<string[]>(row?.blockedUserIdsJson, []);
  if (!list.includes(targetId)) list.push(targetId);
  const now = new Date().toISOString();

  if (row) {
    await db
      .update(userPrivacySettings)
      .set({ blockedUserIdsJson: JSON.stringify(list), updatedAt: now })
      .where(eq(userPrivacySettings.userId, user.id));
  } else {
    await db.insert(userPrivacySettings).values({
      userId: user.id,
      profileVisibility: 'friends',
      allowFriendRequests: 'everyone',
      allowGroupInvites: 'everyone',
      blockedUserIdsJson: JSON.stringify(list),
      updatedAt: now,
    });
  }

  await db
    .delete(friendships)
    .where(
      or(
        and(eq(friendships.requesterId, user.id), eq(friendships.addresseeId, targetId)),
        and(eq(friendships.requesterId, targetId), eq(friendships.addresseeId, user.id)),
      ),
    );

  return c.json({ ok: true, blockedUserIds: list });
});

socialRoutes.delete('/privacy/block/:userId', requireAuth, async (c) => {
  const user = c.get('user');
  if (!user) return c.json(apiError('UNAUTHORIZED', 'Oturum gerekli.'), 401);
  const targetId = c.req.param('userId');
  const db = drizzle(c.env.DB);
  const row = await db
    .select()
    .from(userPrivacySettings)
    .where(eq(userPrivacySettings.userId, user.id))
    .get();
  const list = safeJsonParse<string[]>(row?.blockedUserIdsJson, []).filter((id) => id !== targetId);
  if (row) {
    await db
      .update(userPrivacySettings)
      .set({ blockedUserIdsJson: JSON.stringify(list), updatedAt: new Date().toISOString() })
      .where(eq(userPrivacySettings.userId, user.id));
  }
  return c.json({ ok: true, blockedUserIds: list });
});

socialRoutes.get('/users/search', requireAuth, async (c) => {
  const user = c.get('user');
  if (!user) return c.json(apiError('UNAUTHORIZED', 'Oturum gerekli.'), 401);
  const q = (c.req.query('q') || '').trim().replace(/^@+/, '').toLowerCase();
  if (q.length < 2) return c.json({ users: [] });

  const escaped = q.replace(/[\\%_]/g, '\\$&');
  const db = drizzle(c.env.DB);
  const rows = await db
    .select({ id: users.id, username: users.username, displayName: users.displayName })
    .from(users)
    .where(sql`${users.username} LIKE ${`${escaped}%`} ESCAPE '\\'`)
    .limit(15);

  const myPrivacy = await db
    .select({ blockedJson: userPrivacySettings.blockedUserIdsJson })
    .from(userPrivacySettings)
    .where(eq(userPrivacySettings.userId, user.id))
    .get();
  const myBlocked = new Set(safeJsonParse<string[]>(myPrivacy?.blockedJson, []));

  const candidateIds = rows.map((r) => r.id).filter((id) => id !== user.id && !myBlocked.has(id));
  const otherPrivacies =
    candidateIds.length > 0
      ? await db
          .select({
            userId: userPrivacySettings.userId,
            blockedJson: userPrivacySettings.blockedUserIdsJson,
          })
          .from(userPrivacySettings)
          .where(inArray(userPrivacySettings.userId, candidateIds))
      : [];
  const blockedViewer = new Set(
    otherPrivacies
      .filter((p) => safeJsonParse<string[]>(p.blockedJson, []).includes(user.id))
      .map((p) => p.userId),
  );

  return c.json({
    users: rows.filter(
      (r) => r.id !== user.id && r.username && !myBlocked.has(r.id) && !blockedViewer.has(r.id),
    ),
  });
});

socialRoutes.get('/users/:username', requireAuth, async (c) => {
  const viewer = c.get('user');
  if (!viewer) return c.json(apiError('UNAUTHORIZED', 'Oturum gerekli.'), 401);
  const username = c.req.param('username').replace(/^@+/, '').toLowerCase();
  const db = drizzle(c.env.DB);

  const target = await db.select().from(users).where(eq(users.username, username)).get();
  if (!target) return c.json(apiError('NOT_FOUND', 'Kullanıcı bulunamadı.'), 404);

  if (target.id !== viewer.id && (await isBlockedBetween(db, viewer.id, target.id))) {
    return c.json(apiError('FORBIDDEN', 'Bu profile erişim iznin yok.'), 403);
  }

  const privacy = await db
    .select()
    .from(userPrivacySettings)
    .where(eq(userPrivacySettings.userId, target.id))
    .get();

  const relation = await db
    .select()
    .from(friendships)
    .where(
      or(
        and(eq(friendships.requesterId, viewer.id), eq(friendships.addresseeId, target.id)),
        and(eq(friendships.requesterId, target.id), eq(friendships.addresseeId, viewer.id)),
      ),
    )
    .get();

  const isFriend = relation?.status === 'accepted';
  const isPrivate = privacy?.profileVisibility === 'private' && target.id !== viewer.id;

  return c.json({
    profile: {
      id: target.id,
      username: target.username,
      displayName: target.displayName,
      isFriend,
      friendshipStatus: relation?.status ?? 'none',
      isPrivate: isPrivate && !isFriend,
    },
  });
});

socialRoutes.get('/friends', requireAuth, async (c) => {
  const user = c.get('user');
  if (!user) return c.json(apiError('UNAUTHORIZED', 'Oturum gerekli.'), 401);
  const db = drizzle(c.env.DB);

  const rows = await db
    .select()
    .from(friendships)
    .where(or(eq(friendships.requesterId, user.id), eq(friendships.addresseeId, user.id)));

  const otherIds = rows.map((r) => (r.requesterId === user.id ? r.addresseeId : r.requesterId));
  const userRows =
    otherIds.length > 0
      ? await db
          .select({ id: users.id, username: users.username, displayName: users.displayName })
          .from(users)
          .where(inArray(users.id, otherIds))
      : [];
  const userMap = new Map(userRows.map((u) => [u.id, u]));

  const friends = rows
    .filter((r) => r.status === 'accepted')
    .map((r) => {
      const otherId = r.requesterId === user.id ? r.addresseeId : r.requesterId;
      const u = userMap.get(otherId);
      return { id: otherId, username: u?.username ?? null, displayName: u?.displayName ?? '' };
    });

  const incoming = rows
    .filter((r) => r.status === 'pending' && r.addresseeId === user.id)
    .map((r) => {
      const u = userMap.get(r.requesterId);
      return {
        requestId: r.id,
        userId: r.requesterId,
        username: u?.username ?? null,
        displayName: u?.displayName ?? '',
      };
    });

  const outgoing = rows
    .filter((r) => r.status === 'pending' && r.requesterId === user.id)
    .map((r) => {
      const u = userMap.get(r.addresseeId);
      return {
        requestId: r.id,
        userId: r.addresseeId,
        username: u?.username ?? null,
        displayName: u?.displayName ?? '',
      };
    });

  return c.json({ friends, incoming, outgoing });
});

const friendReqSchema = z.object({
  targetUserId: z.string().min(1),
});

socialRoutes.post('/friends/requests', requireAuth, validateJson(friendReqSchema), async (c) => {
  const user = c.get('user');
  if (!user) return c.json(apiError('UNAUTHORIZED', 'Oturum gerekli.'), 401);
  const { targetUserId } = c.req.valid('json');
  if (targetUserId === user.id) {
    return c.json(apiError('BAD_REQUEST', 'Kendine arkadaşlık isteği gönderemezsin.'), 400);
  }

  const db = drizzle(c.env.DB);
  const targetUser = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.id, targetUserId))
    .get();
  if (!targetUser) {
    return c.json(apiError('NOT_FOUND', 'Kullanıcı bulunamadı.'), 404);
  }

  if (await isBlockedBetween(db, user.id, targetUserId)) {
    return c.json(apiError('FORBIDDEN', 'Bu kullanıcıya istek gönderemezsin.'), 403);
  }

  const privacy = await db
    .select()
    .from(userPrivacySettings)
    .where(eq(userPrivacySettings.userId, targetUserId))
    .get();

  if (privacy?.allowFriendRequests === 'nobody') {
    return c.json(
      apiError('FORBIDDEN', 'Bu kullanıcı şu anda arkadaşlık isteği kabul etmiyor.'),
      403,
    );
  }

  const existing = await db
    .select()
    .from(friendships)
    .where(
      or(
        and(eq(friendships.requesterId, user.id), eq(friendships.addresseeId, targetUserId)),
        and(eq(friendships.requesterId, targetUserId), eq(friendships.addresseeId, user.id)),
      ),
    )
    .get();
  if (existing) {
    return c.json({ requestId: existing.id, status: existing.status });
  }

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  await db.batch([
    db.insert(friendships).values({
      id,
      requesterId: user.id,
      addresseeId: targetUserId,
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    }),
    db.insert(notifications).values({
      id: crypto.randomUUID(),
      userId: targetUserId,
      type: 'friend_request',
      payloadJson: JSON.stringify({
        requestId: id,
        fromUsername: user.username,
        message: `@${user.username ?? 'kullanıcı'} sana arkadaşlık isteği gönderdi.`,
      }),
      createdAt: now,
    }),
  ]);

  return c.json({ requestId: id, status: 'pending' }, 201);
});

const respondSchema = z.object({ action: z.enum(['accept', 'decline']) });

socialRoutes.post(
  '/friends/requests/:id/respond',
  requireAuth,
  validateJson(respondSchema),
  async (c) => {
    const user = c.get('user');
    if (!user) return c.json(apiError('UNAUTHORIZED', 'Oturum gerekli.'), 401);
    const requestId = c.req.param('id');
    const { action } = c.req.valid('json');
    const db = drizzle(c.env.DB);

    const row = await db
      .select()
      .from(friendships)
      .where(and(eq(friendships.id, requestId), eq(friendships.addresseeId, user.id)))
      .get();
    if (!row) return c.json(apiError('NOT_FOUND', 'İstek bulunamadı.'), 404);

    if (action === 'decline') {
      await db.delete(friendships).where(eq(friendships.id, requestId));
      return c.json({ ok: true, status: 'declined' });
    }

    await db
      .update(friendships)
      .set({ status: 'accepted', updatedAt: new Date().toISOString() })
      .where(eq(friendships.id, requestId));
    return c.json({ ok: true, status: 'accepted' });
  },
);

socialRoutes.delete('/friends/:userId', requireAuth, async (c) => {
  const user = c.get('user');
  if (!user) return c.json(apiError('UNAUTHORIZED', 'Oturum gerekli.'), 401);
  const targetId = c.req.param('userId');
  const db = drizzle(c.env.DB);
  await db
    .delete(friendships)
    .where(
      or(
        and(eq(friendships.requesterId, user.id), eq(friendships.addresseeId, targetId)),
        and(eq(friendships.requesterId, targetId), eq(friendships.addresseeId, user.id)),
      ),
    );
  return c.json({ ok: true });
});

socialRoutes.get('/groups', requireAuth, async (c) => {
  const user = c.get('user');
  if (!user) return c.json(apiError('UNAUTHORIZED', 'Oturum gerekli.'), 401);
  const db = drizzle(c.env.DB);

  const memberships = await db.select().from(groupMembers).where(eq(groupMembers.userId, user.id));
  const groupIds = memberships.map((m) => m.groupId);
  if (groupIds.length === 0) return c.json({ groups: [] });

  const [groupRows, memberCounts, groupHabits] = await Promise.all([
    db.select().from(groups).where(inArray(groups.id, groupIds)),
    db
      .select({ groupId: groupMembers.groupId, cnt: count() })
      .from(groupMembers)
      .where(inArray(groupMembers.groupId, groupIds))
      .groupBy(groupMembers.groupId),
    db
      .select({
        id: habits.id,
        groupId: habits.groupId,
        templateHabitId: habits.templateHabitId,
        archivedAt: habits.archivedAt,
      })
      .from(habits)
      .where(inArray(habits.groupId, groupIds)),
  ]);

  const memberCountMap = new Map(memberCounts.map((m) => [m.groupId, m.cnt]));
  const rootHabitsByGroup = new Map<string, Set<string>>();
  for (const h of groupHabits) {
    if (!h.groupId || h.archivedAt) continue;
    const set = rootHabitsByGroup.get(h.groupId) ?? new Set<string>();
    set.add(h.templateHabitId ?? h.id);
    rootHabitsByGroup.set(h.groupId, set);
  }

  const enriched = groupRows.map((g) => ({
    ...g,
    memberCount: memberCountMap.get(g.id) ?? 1,
    habitCount: rootHabitsByGroup.get(g.id)?.size ?? 0,
    myRole: memberships.find((m) => m.groupId === g.id)?.role ?? 'member',
  }));

  return c.json({ groups: enriched });
});

socialRoutes.post('/groups', requireAuth, validateJson(createGroupSchema), async (c) => {
  const user = c.get('user');
  if (!user) return c.json(apiError('UNAUTHORIZED', 'Oturum gerekli.'), 401);
  const input = c.req.valid('json');
  const db = drizzle(c.env.DB);
  const now = new Date().toISOString();
  const groupId = crypto.randomUUID();

  await db.batch([
    db.insert(groups).values({
      id: groupId,
      name: input.name,
      description: input.description,
      ownerId: user.id,
      createdAt: now,
      updatedAt: now,
    }),
    db.insert(groupMembers).values({
      id: crypto.randomUUID(),
      groupId,
      userId: user.id,
      role: 'owner',
      joinedAt: now,
    }),
  ]);

  return c.json({ id: groupId, name: input.name, description: input.description }, 201);
});

socialRoutes.get('/groups/:id', requireAuth, async (c) => {
  const user = c.get('user');
  if (!user) return c.json(apiError('UNAUTHORIZED', 'Oturum gerekli.'), 401);
  const groupId = c.req.param('id');
  const db = drizzle(c.env.DB);

  const member = await db
    .select()
    .from(groupMembers)
    .where(and(eq(groupMembers.groupId, groupId), eq(groupMembers.userId, user.id)))
    .get();
  if (!member) return c.json(apiError('FORBIDDEN', 'Bu grubun üyesi değilsin.'), 403);

  const group = await db.select().from(groups).where(eq(groups.id, groupId)).get();
  if (!group) return c.json(apiError('NOT_FOUND', 'Grup bulunamadı.'), 404);

  const memberRows = await db
    .select({
      userId: groupMembers.userId,
      role: groupMembers.role,
      username: users.username,
      displayName: users.displayName,
    })
    .from(groupMembers)
    .innerJoin(users, eq(users.id, groupMembers.userId))
    .where(eq(groupMembers.groupId, groupId));

  const activeMemberIds = new Set(memberRows.map((m) => m.userId));
  const rawGroupHabits = await db.select().from(habits).where(eq(habits.groupId, groupId));
  const activeMemberHabits = rawGroupHabits.filter(
    (h) => !h.archivedAt && activeMemberIds.has(h.userId),
  );

  // Deduplicate cloned group habits by template root ID, prioritizing caller's own habit ID
  const rootMap = new Map<string, (typeof activeMemberHabits)[number]>();
  const habitToRoot = new Map<string, string>();
  for (const h of activeMemberHabits) {
    const rootKey = h.templateHabitId ?? h.id;
    habitToRoot.set(h.id, rootKey);
    const existing = rootMap.get(rootKey);
    if (!existing || h.userId === user.id) {
      rootMap.set(rootKey, h);
    }
  }

  const normalizedHabits = [...rootMap.entries()].map(([rootKey, h]) => ({
    id: h.id,
    rootId: rootKey,
    name: h.name,
    tracking: h.tracking,
    direction: h.direction,
    target: h.target,
    unit: h.unit,
  }));

  const weekDays = weekDaysIso(localDateIsoForTz(user.timezone), user.weekStart);
  const allHabitIds = activeMemberHabits.map((h) => h.id);
  const weekCheckins =
    allHabitIds.length > 0
      ? await db
          .select()
          .from(checkins)
          .where(and(inArray(checkins.habitId, allHabitIds), inArray(checkins.habitDate, weekDays)))
      : [];

  // Map each checkin's habitId to the canonical habit ID displayed in `normalizedHabits`
  const rootToCanonicalId = new Map(normalizedHabits.map((nh) => [nh.rootId, nh.id]));
  const habitDirMap = new Map(activeMemberHabits.map((h) => [h.id, h.direction]));

  const filteredCheckins = weekCheckins
    .filter((ck) => {
      if (ck.deleted || !activeMemberIds.has(ck.userId)) return false;
      const dir = habitDirMap.get(ck.habitId);
      return ck.value > 0 || dir === 'at_most';
    })
    .map((ck) => {
      const rootKey = habitToRoot.get(ck.habitId) ?? ck.habitId;
      return {
        habitId: rootToCanonicalId.get(rootKey) ?? ck.habitId,
        userId: ck.userId,
        habitDate: ck.habitDate,
        value: ck.value,
      };
    });

  return c.json({
    group,
    myRole: member.role,
    members: memberRows,
    habits: normalizedHabits,
    weekDays,
    checkins: filteredCheckins,
  });
});

socialRoutes.patch('/groups/:id', requireAuth, validateJson(createGroupSchema), async (c) => {
  const user = c.get('user');
  if (!user) return c.json(apiError('UNAUTHORIZED', 'Oturum gerekli.'), 401);
  const groupId = c.req.param('id');
  const input = c.req.valid('json');
  const db = drizzle(c.env.DB);

  const group = await db.select().from(groups).where(eq(groups.id, groupId)).get();
  if (!group || group.ownerId !== user.id) {
    return c.json(
      apiError('FORBIDDEN', 'Yalnızca grup sahibi grup bilgilerini düzenleyebilir.'),
      403,
    );
  }

  await db
    .update(groups)
    .set({
      name: input.name,
      description: input.description,
      updatedAt: new Date().toISOString(),
    })
    .where(eq(groups.id, groupId));

  return c.json({ ok: true, name: input.name, description: input.description });
});

socialRoutes.delete('/groups/:id/members/:userId', requireAuth, async (c) => {
  const user = c.get('user');
  if (!user) return c.json(apiError('UNAUTHORIZED', 'Oturum gerekli.'), 401);
  const groupId = c.req.param('id');
  const targetUserId = c.req.param('userId');
  const db = drizzle(c.env.DB);

  const group = await db.select().from(groups).where(eq(groups.id, groupId)).get();
  if (!group || group.ownerId !== user.id) {
    return c.json(apiError('FORBIDDEN', 'Yalnızca grup sahibi üye çıkarabilir.'), 403);
  }
  if (targetUserId === user.id) {
    return c.json(
      apiError('BAD_REQUEST', 'Kendini çıkaramazsın; bunun yerine gruptan ayrıl.'),
      400,
    );
  }

  await db.batch([
    db
      .delete(groupMembers)
      .where(and(eq(groupMembers.groupId, groupId), eq(groupMembers.userId, targetUserId))),
    db
      .update(habits)
      .set({ groupId: null, updatedAt: new Date().toISOString() })
      .where(and(eq(habits.groupId, groupId), eq(habits.userId, targetUserId))),
  ]);

  return c.json({ ok: true });
});

socialRoutes.post('/groups/:id/leave', requireAuth, async (c) => {
  const user = c.get('user');
  if (!user) return c.json(apiError('UNAUTHORIZED', 'Oturum gerekli.'), 401);
  const groupId = c.req.param('id');
  const db = drizzle(c.env.DB);

  const members = await db.select().from(groupMembers).where(eq(groupMembers.groupId, groupId));
  const me = members.find((m) => m.userId === user.id);
  if (!me) return c.json(apiError('NOT_FOUND', 'Üyelik bulunamadı.'), 404);

  if (me.role === 'owner' && members.length > 1) {
    return c.json(
      apiError('TRANSFER_REQUIRED', 'Gruptan ayrılmadan önce sahipliği başka bir üyeye devret.'),
      409,
    );
  }

  if (members.length === 1) {
    await db.batch([
      db
        .update(habits)
        .set({ groupId: null, updatedAt: new Date().toISOString() })
        .where(and(eq(habits.groupId, groupId), eq(habits.userId, user.id))),
      db.delete(groups).where(eq(groups.id, groupId)),
    ]);
  } else {
    await db.batch([
      db
        .delete(groupMembers)
        .where(and(eq(groupMembers.groupId, groupId), eq(groupMembers.userId, user.id))),
      db
        .update(habits)
        .set({ groupId: null, updatedAt: new Date().toISOString() })
        .where(and(eq(habits.groupId, groupId), eq(habits.userId, user.id))),
    ]);
  }

  return c.json({ ok: true });
});

const transferSchema = z.object({ targetUserId: z.string().min(1) });
socialRoutes.post('/groups/:id/transfer', requireAuth, validateJson(transferSchema), async (c) => {
  const user = c.get('user');
  if (!user) return c.json(apiError('UNAUTHORIZED', 'Oturum gerekli.'), 401);
  const groupId = c.req.param('id');
  const { targetUserId } = c.req.valid('json');
  if (targetUserId === user.id) {
    return c.json(apiError('BAD_REQUEST', 'Sahipliği kendine devredemezsin.'), 400);
  }

  const db = drizzle(c.env.DB);
  const group = await db.select().from(groups).where(eq(groups.id, groupId)).get();
  if (!group || group.ownerId !== user.id) {
    return c.json(apiError('FORBIDDEN', 'Yalnızca grup sahibi sahipliği devredebilir.'), 403);
  }

  const targetMember = await db
    .select({ id: groupMembers.id })
    .from(groupMembers)
    .where(and(eq(groupMembers.groupId, groupId), eq(groupMembers.userId, targetUserId)))
    .get();
  if (!targetMember) {
    return c.json(apiError('NOT_FOUND', 'Hedef kullanıcı bu grubun üyesi değil.'), 404);
  }

  await db.batch([
    db
      .update(groupMembers)
      .set({ role: 'member' })
      .where(and(eq(groupMembers.groupId, groupId), eq(groupMembers.userId, user.id))),
    db
      .update(groupMembers)
      .set({ role: 'owner' })
      .where(and(eq(groupMembers.groupId, groupId), eq(groupMembers.userId, targetUserId))),
    db
      .update(groups)
      .set({ ownerId: targetUserId, updatedAt: new Date().toISOString() })
      .where(eq(groups.id, groupId)),
  ]);

  return c.json({ ok: true });
});

socialRoutes.post('/groups/:id/reactions', requireAuth, validateJson(reactionSchema), async (c) => {
  const user = c.get('user');
  if (!user) return c.json(apiError('UNAUTHORIZED', 'Oturum gerekli.'), 401);
  const groupId = c.req.param('id');
  const body = c.req.valid('json');
  if (body.targetUserId === user.id) {
    return c.json(apiError('BAD_REQUEST', 'Kendine teşvik gönderemezsin.'), 400);
  }

  const db = drizzle(c.env.DB);
  const members = await db
    .select({ userId: groupMembers.userId })
    .from(groupMembers)
    .where(eq(groupMembers.groupId, groupId));
  const memberSet = new Set(members.map((m) => m.userId));
  if (!memberSet.has(user.id)) {
    return c.json(apiError('FORBIDDEN', 'Bu grubun üyesi değilsin.'), 403);
  }
  if (!memberSet.has(body.targetUserId)) {
    return c.json(apiError('NOT_FOUND', 'Hedef kullanıcı bu grubun üyesi değil.'), 404);
  }

  if (await isBlockedBetween(db, user.id, body.targetUserId)) {
    return c.json(apiError('FORBIDDEN', 'Bu kullanıcıya teşvik gönderemezsin.'), 403);
  }

  const today = localDateIsoForTz(user.timezone);
  const sentToday = await db
    .select({ id: groupReactions.id })
    .from(groupReactions)
    .where(
      and(
        eq(groupReactions.groupId, groupId),
        eq(groupReactions.senderUserId, user.id),
        eq(groupReactions.targetUserId, body.targetUserId),
        eq(groupReactions.habitDate, today),
      ),
    );
  if (sentToday.length >= 2) {
    return c.json(
      apiError('REACTION_LIMIT', 'Bugün bu üyeye en fazla 2 teşvik gönderebilirsin.'),
      429,
    );
  }

  const now = new Date().toISOString();
  const reactionEmoji = body.reactionType === 'cheer' ? '👏' : '👋';
  await db.batch([
    db.insert(groupReactions).values({
      id: crypto.randomUUID(),
      groupId,
      senderUserId: user.id,
      targetUserId: body.targetUserId,
      habitDate: today,
      reactionType: body.reactionType,
      emoji: reactionEmoji,
      message: body.message,
      createdAt: now,
    }),
    db.insert(notifications).values({
      id: crypto.randomUUID(),
      userId: body.targetUserId,
      type: 'reaction',
      payloadJson: JSON.stringify({
        groupId,
        fromUsername: user.username,
        emoji: reactionEmoji,
        message: `@${user.username ?? 'üye'} sana ${reactionEmoji} gönderdi.`,
      }),
      createdAt: now,
    }),
  ]);

  return c.json({ ok: true }, 201);
});

socialRoutes.post('/invites', requireAuth, validateJson(createInviteSchema), async (c) => {
  const user = c.get('user');
  if (!user) return c.json(apiError('UNAUTHORIZED', 'Oturum gerekli.'), 401);
  const body = c.req.valid('json');
  const db = drizzle(c.env.DB);

  if (body.type === 'group') {
    const member = await db
      .select()
      .from(groupMembers)
      .where(and(eq(groupMembers.groupId, body.groupId), eq(groupMembers.userId, user.id)))
      .get();
    if (!member) return c.json(apiError('FORBIDDEN', 'Bu gruba davet oluşturamazsın.'), 403);
  }

  const token = randomTokenHex(16);
  const now = new Date().toISOString();
  const expiresAt = new Date(Date.now() + 7 * 86_400_000).toISOString();
  await db.insert(invites).values({
    id: crypto.randomUUID(),
    type: body.type,
    groupId: body.type === 'group' ? body.groupId : null,
    inviterId: user.id,
    token,
    status: 'pending',
    expiresAt,
    createdAt: now,
  });

  return c.json({ token, expiresAt }, 201);
});

socialRoutes.get('/invites/:token', async (c) => {
  const token = c.req.param('token');
  const db = drizzle(c.env.DB);
  const inv = await db.select().from(invites).where(eq(invites.token, token)).get();
  if (!inv) return c.json(apiError('NOT_FOUND', 'Davet bağlantısı bulunamadı.'), 404);
  if (inv.status !== 'pending' || inv.expiresAt <= new Date().toISOString()) {
    return c.json(apiError('INVITE_EXPIRED', 'Bu davet bağlantısı artık geçerli değil.'), 410);
  }

  const inviter = await db
    .select({ username: users.username, displayName: users.displayName })
    .from(users)
    .where(eq(users.id, inv.inviterId))
    .get();

  let groupInfo: { id: string; name: string; memberCount: number } | null = null;
  let alreadyMember = false;
  const viewer = c.get('user');

  if (inv.type === 'group' && inv.groupId) {
    const g = await db.select().from(groups).where(eq(groups.id, inv.groupId)).get();
    const members = await db
      .select({ id: groupMembers.id, userId: groupMembers.userId })
      .from(groupMembers)
      .where(eq(groupMembers.groupId, inv.groupId));
    if (g) groupInfo = { id: g.id, name: g.name, memberCount: members.length };
    if (viewer) {
      alreadyMember = members.some((m) => m.userId === viewer.id);
    }
  } else if (viewer && inv.inviterId !== viewer.id) {
    const existingFriend = await db
      .select({ id: friendships.id })
      .from(friendships)
      .where(
        and(
          eq(friendships.status, 'accepted'),
          or(
            and(eq(friendships.requesterId, inv.inviterId), eq(friendships.addresseeId, viewer.id)),
            and(eq(friendships.requesterId, viewer.id), eq(friendships.addresseeId, inv.inviterId)),
          ),
        ),
      )
      .get();
    alreadyMember = Boolean(existingFriend);
  }

  return c.json({
    invite: {
      token: inv.token,
      type: inv.type,
      inviterUsername: inviter?.username ?? null,
      inviterDisplayName: inviter?.displayName ?? '',
      group: groupInfo,
      alreadyMember,
      expiresAt: inv.expiresAt,
    },
  });
});

socialRoutes.post(
  '/invites/:token/respond',
  requireAuth,
  validateJson(respondSchema),
  async (c) => {
    const user = c.get('user');
    if (!user) return c.json(apiError('UNAUTHORIZED', 'Oturum gerekli.'), 401);
    const token = c.req.param('token');
    const { action } = c.req.valid('json');
    const db = drizzle(c.env.DB);

    const inv = await db.select().from(invites).where(eq(invites.token, token)).get();
    if (!inv || inv.status !== 'pending' || inv.expiresAt <= new Date().toISOString()) {
      return c.json(apiError('INVITE_EXPIRED', 'Bu davet bağlantısı artık geçerli değil.'), 410);
    }

    const now = new Date().toISOString();
    if (action === 'decline') {
      // Only mark 1-to-1 friend invites declined; multi-use group invite links stay valid for others
      if (inv.type === 'friend') {
        await db.update(invites).set({ status: 'declined' }).where(eq(invites.id, inv.id));
      }
      return c.json({ ok: true, status: 'declined' });
    }

    if (inv.inviterId !== user.id && (await isBlockedBetween(db, inv.inviterId, user.id))) {
      return c.json(apiError('FORBIDDEN', 'Bu daveti kabul edemezsin.'), 403);
    }

    if (inv.type === 'group' && inv.groupId) {
      const privacy = await db
        .select({ allowGroupInvites: userPrivacySettings.allowGroupInvites })
        .from(userPrivacySettings)
        .where(eq(userPrivacySettings.userId, user.id))
        .get();
      if (privacy?.allowGroupInvites === 'nobody') {
        return c.json(
          apiError('FORBIDDEN', 'Grup davetleri gizlilik ayarlarından kapatılmış.'),
          403,
        );
      }
      if (privacy?.allowGroupInvites === 'friends' && inv.inviterId !== user.id) {
        const friendship = await db
          .select({ id: friendships.id })
          .from(friendships)
          .where(
            and(
              eq(friendships.status, 'accepted'),
              or(
                and(
                  eq(friendships.requesterId, user.id),
                  eq(friendships.addresseeId, inv.inviterId),
                ),
                and(
                  eq(friendships.requesterId, inv.inviterId),
                  eq(friendships.addresseeId, user.id),
                ),
              ),
            ),
          )
          .get();
        if (!friendship) {
          return c.json(apiError('FORBIDDEN', 'Grup davetleri yalnızca arkadaşlarına açık.'), 403);
        }
      }

      const existing = await db
        .select()
        .from(groupMembers)
        .where(and(eq(groupMembers.groupId, inv.groupId), eq(groupMembers.userId, user.id)))
        .get();

      if (!existing) {
        const templateRows = await db.select().from(habits).where(eq(habits.groupId, inv.groupId));
        const userExistingRoots = new Set(
          templateRows
            .filter((t) => t.userId === user.id && !t.archivedAt)
            .map((t) => t.templateHabitId ?? t.id),
        );
        const seenTemplates = new Set<string>();
        const joinDay = localDateIsoForTz(user.timezone);

        const stmts: BatchItem<'sqlite'>[] = [
          db.insert(groupMembers).values({
            id: crypto.randomUUID(),
            groupId: inv.groupId,
            userId: user.id,
            role: 'member',
            joinedAt: now,
          }),
        ];

        for (const tpl of templateRows) {
          if (tpl.archivedAt || tpl.userId === user.id) continue;
          const rootId = tpl.templateHabitId ?? tpl.id;
          if (seenTemplates.has(rootId) || userExistingRoots.has(rootId)) continue;
          seenTemplates.add(rootId);

          const newId = crypto.randomUUID();
          const schedule =
            tpl.scheduleType === 'weekdays'
              ? {
                  type: 'weekdays',
                  days: safeJsonParse<number[]>(tpl.scheduleDays, [1, 2, 3, 4, 5]),
                }
              : tpl.scheduleType === 'weekly_quota'
                ? { type: 'weekly_quota', timesPerWeek: tpl.timesPerWeek ?? 3 }
                : { type: 'daily' };

          stmts.push(
            db.insert(habits).values({
              id: newId,
              userId: user.id,
              groupId: inv.groupId,
              name: tpl.name,
              tracking: tpl.tracking,
              direction: tpl.direction,
              unit: tpl.unit,
              target: tpl.target,
              scheduleType: tpl.scheduleType,
              scheduleDays: tpl.scheduleDays,
              timesPerWeek: tpl.timesPerWeek,
              reminderTime: tpl.reminderTime,
              startDate: tpl.startDate,
              paused: 0,
              archivedAt: null,
              progressionJson: tpl.progressionJson,
              birikenEnabled: tpl.birikenEnabled,
              birikenCapMult: tpl.birikenCapMult,
              birikenResetAt: null,
              templateHabitId: rootId,
              joinedDate: joinDay,
              createdAt: now,
              updatedAt: now,
            }),
            db.insert(habitVersions).values({
              id: crypto.randomUUID(),
              habitId: newId,
              userId: user.id,
              effectiveFrom: tpl.startDate,
              settingsJson: JSON.stringify({
                name: tpl.name,
                tracking: tpl.tracking,
                direction: tpl.direction,
                unit: tpl.unit,
                target: tpl.target,
                schedule,
                reminderTime: tpl.reminderTime,
                paused: false,
                archivedAt: null,
                progression: safeJsonParse(tpl.progressionJson, null),
                birikenEnabled: Boolean(tpl.birikenEnabled),
                birikenCapMult: tpl.birikenCapMult ?? 2,
              }),
              createdAt: now,
            }),
          );
        }

        await db.batch(stmts as [BatchItem<'sqlite'>, ...BatchItem<'sqlite'>[]]);
      }
      return c.json({ ok: true, status: 'accepted', groupId: inv.groupId });
    }

    // Friend invites are single-use: atomically claim pending invite
    const claimed = await c.env.DB.prepare(
      `UPDATE invites SET status = 'accepted' WHERE id = ? AND status = 'pending'`,
    )
      .bind(inv.id)
      .run();
    if ((claimed.meta?.changes ?? 0) === 0) {
      return c.json(apiError('INVITE_EXPIRED', 'Bu davet bağlantısı artık geçerli değil.'), 410);
    }

    if (inv.inviterId !== user.id) {
      const existingFriend = await db
        .select()
        .from(friendships)
        .where(
          or(
            and(eq(friendships.requesterId, inv.inviterId), eq(friendships.addresseeId, user.id)),
            and(eq(friendships.requesterId, user.id), eq(friendships.addresseeId, inv.inviterId)),
          ),
        )
        .get();
      if (!existingFriend) {
        await db.insert(friendships).values({
          id: crypto.randomUUID(),
          requesterId: inv.inviterId,
          addresseeId: user.id,
          status: 'accepted',
          createdAt: now,
          updatedAt: now,
        });
      }
    }

    return c.json({ ok: true, status: 'accepted' });
  },
);
