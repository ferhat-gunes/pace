import { zValidator } from '@hono/zod-validator';
import { localDateIso, weekDaysIso } from '@shared/domain';
import {
  createGroupSchema,
  createInviteSchema,
  privacySettingsSchema,
  reactionSchema,
  usernameSchema,
} from '@shared/schemas';
import { and, desc, eq, inArray, like, or } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/d1';
import { Hono } from 'hono';
import { z } from 'zod';
import {
  checkins,
  friendships,
  groupMembers,
  groupReactions,
  groups,
  habits,
  invites,
  notifications,
  userPrivacySettings,
  users,
} from '../../../db/schema';
import { randomTokenHex, requireAuth } from '../middleware';
import { type AppBindings, apiError } from '../types';

export const socialRoutes = new Hono<AppBindings>();

const updateProfileSchema = z.object({
  displayName: z.string().trim().max(40).optional(),
  username: usernameSchema.optional(),
  weekStart: z.union([z.literal(0), z.literal(1)]).optional(),
  timezone: z.string().min(2).max(60).optional(),
});

socialRoutes.get('/profile', requireAuth, async (c) => {
  const user = c.get('user');
  if (!user) return c.json(apiError('UNAUTHORIZED', 'Oturum gerekli.'), 401);
  return c.json({ user });
});

socialRoutes.patch('/profile', requireAuth, zValidator('json', updateProfileSchema), async (c) => {
  const user = c.get('user');
  if (!user) return c.json(apiError('UNAUTHORIZED', 'Oturum gerekli.'), 401);
  const body = c.req.valid('json');
  const db = drizzle(c.env.DB);

  if (body.username && body.username !== user.username) {
    const taken = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.username, body.username))
      .get();
    if (taken && taken.id !== user.id) {
      return c.json(apiError('USERNAME_TAKEN', 'Bu kullanıcı adı zaten alınmış.'), 409);
    }
  }

  const now = new Date().toISOString();
  await db
    .update(users)
    .set({
      displayName: body.displayName ?? user.displayName,
      username: body.username ?? user.username,
      weekStart: body.weekStart ?? user.weekStart,
      timezone: body.timezone ?? user.timezone,
      updatedAt: now,
    })
    .where(eq(users.id, user.id));

  return c.json({
    user: {
      ...user,
      displayName: body.displayName ?? user.displayName,
      username: body.username ?? user.username,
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
  const blockedIds: string[] = row ? (JSON.parse(row.blockedUserIdsJson) as string[]) : [];
  return c.json({
    profileVisibility: (row?.profileVisibility ?? 'friends') as 'friends' | 'private',
    allowFriendRequests: (row?.allowFriendRequests ?? 'everyone') as 'everyone' | 'nobody',
    allowGroupInvites: (row?.allowGroupInvites ?? 'everyone') as 'everyone' | 'friends' | 'nobody',
    blockedUserIds: blockedIds,
  });
});

socialRoutes.patch(
  '/privacy',
  requireAuth,
  zValidator('json', privacySettingsSchema),
  async (c) => {
    const user = c.get('user');
    if (!user) return c.json(apiError('UNAUTHORIZED', 'Oturum gerekli.'), 401);
    const body = c.req.valid('json');
    const db = drizzle(c.env.DB);
    const now = new Date().toISOString();

    const existing = await db
      .select()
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
  },
);

socialRoutes.post('/privacy/block/:userId', requireAuth, async (c) => {
  const user = c.get('user');
  if (!user) return c.json(apiError('UNAUTHORIZED', 'Oturum gerekli.'), 401);
  const targetId = c.req.param('userId');
  const db = drizzle(c.env.DB);
  const row = await db
    .select()
    .from(userPrivacySettings)
    .where(eq(userPrivacySettings.userId, user.id))
    .get();
  const list = row ? (JSON.parse(row.blockedUserIdsJson) as string[]) : [];
  if (!list.includes(targetId)) list.push(targetId);

  await db
    .update(userPrivacySettings)
    .set({ blockedUserIdsJson: JSON.stringify(list), updatedAt: new Date().toISOString() })
    .where(eq(userPrivacySettings.userId, user.id));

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
  const list = (row ? (JSON.parse(row.blockedUserIdsJson) as string[]) : []).filter(
    (id) => id !== targetId,
  );
  await db
    .update(userPrivacySettings)
    .set({ blockedUserIdsJson: JSON.stringify(list), updatedAt: new Date().toISOString() })
    .where(eq(userPrivacySettings.userId, user.id));
  return c.json({ ok: true, blockedUserIds: list });
});

socialRoutes.get('/users/search', requireAuth, async (c) => {
  const user = c.get('user');
  if (!user) return c.json(apiError('UNAUTHORIZED', 'Oturum gerekli.'), 401);
  const q = (c.req.query('q') || '').trim().replace(/^@+/, '').toLowerCase();
  if (q.length < 2) return c.json({ users: [] });

  const db = drizzle(c.env.DB);
  const rows = await db
    .select({ id: users.id, username: users.username, displayName: users.displayName })
    .from(users)
    .where(like(users.username, `${q}%`))
    .limit(10);

  return c.json({
    users: rows.filter((r) => r.id !== user.id && r.username),
  });
});

socialRoutes.get('/users/:username', requireAuth, async (c) => {
  const viewer = c.get('user');
  if (!viewer) return c.json(apiError('UNAUTHORIZED', 'Oturum gerekli.'), 401);
  const username = c.req.param('username').replace(/^@+/, '').toLowerCase();
  const db = drizzle(c.env.DB);

  const target = await db.select().from(users).where(eq(users.username, username)).get();
  if (!target) return c.json(apiError('NOT_FOUND', 'Kullanıcı bulunamadı.'), 404);

  const privacy = await db
    .select()
    .from(userPrivacySettings)
    .where(eq(userPrivacySettings.userId, target.id))
    .get();
  const blocked: string[] = privacy ? (JSON.parse(privacy.blockedUserIdsJson) as string[]) : [];
  if (blocked.includes(viewer.id)) {
    return c.json(apiError('FORBIDDEN', 'Bu profile erişim iznin yok.'), 403);
  }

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

socialRoutes.post(
  '/friends/requests',
  requireAuth,
  zValidator('json', friendReqSchema),
  async (c) => {
    const user = c.get('user');
    if (!user) return c.json(apiError('UNAUTHORIZED', 'Oturum gerekli.'), 401);
    const { targetUserId } = c.req.valid('json');
    if (targetUserId === user.id) {
      return c.json(apiError('BAD_REQUEST', 'Kendine arkadaşlık isteği gönderemezsin.'), 400);
    }

    const db = drizzle(c.env.DB);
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
    await db.insert(friendships).values({
      id,
      requesterId: user.id,
      addresseeId: targetUserId,
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    });

    await db.insert(notifications).values({
      id: crypto.randomUUID(),
      userId: targetUserId,
      type: 'friend_request',
      payloadJson: JSON.stringify({
        requestId: id,
        fromUsername: user.username,
        message: `@${user.username ?? 'kullanıcı'} sana arkadaşlık isteği gönderdi.`,
      }),
      createdAt: now,
    });

    return c.json({ requestId: id, status: 'pending' }, 201);
  },
);

const respondSchema = z.object({ action: z.enum(['accept', 'decline']) });

socialRoutes.post(
  '/friends/requests/:id/respond',
  requireAuth,
  zValidator('json', respondSchema),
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

  const groupRows = await db.select().from(groups).where(inArray(groups.id, groupIds));
  const allMembers = await db
    .select()
    .from(groupMembers)
    .where(inArray(groupMembers.groupId, groupIds));
  const allGroupHabits = await db.select().from(habits).where(inArray(habits.groupId, groupIds));

  const enriched = groupRows.map((g) => ({
    ...g,
    memberCount: allMembers.filter((m) => m.groupId === g.id).length,
    habitCount: allGroupHabits.filter((h) => h.groupId === g.id && !h.archivedAt).length,
    myRole: memberships.find((m) => m.groupId === g.id)?.role ?? 'member',
  }));

  return c.json({ groups: enriched });
});

socialRoutes.post('/groups', requireAuth, zValidator('json', createGroupSchema), async (c) => {
  const user = c.get('user');
  if (!user) return c.json(apiError('UNAUTHORIZED', 'Oturum gerekli.'), 401);
  const input = c.req.valid('json');
  const db = drizzle(c.env.DB);
  const now = new Date().toISOString();
  const groupId = crypto.randomUUID();

  await db.insert(groups).values({
    id: groupId,
    name: input.name,
    description: input.description,
    ownerId: user.id,
    createdAt: now,
    updatedAt: now,
  });

  await db.insert(groupMembers).values({
    id: crypto.randomUUID(),
    groupId,
    userId: user.id,
    role: 'owner',
    joinedAt: now,
  });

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

  const groupHabits = await db.select().from(habits).where(eq(habits.groupId, groupId));
  const weekDays = weekDaysIso(localDateIso(), user.weekStart);
  const habitIds = groupHabits.map((h) => h.id);

  const weekCheckins =
    habitIds.length > 0
      ? await db
          .select()
          .from(checkins)
          .where(and(inArray(checkins.habitId, habitIds), inArray(checkins.habitDate, weekDays)))
      : [];

  return c.json({
    group,
    myRole: member.role,
    members: memberRows,
    habits: groupHabits.filter((h) => !h.archivedAt),
    weekDays,
    checkins: weekCheckins.filter((ck) => !ck.deleted && ck.value > 0),
  });
});

socialRoutes.patch('/groups/:id', requireAuth, zValidator('json', createGroupSchema), async (c) => {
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

  await db
    .delete(groupMembers)
    .where(and(eq(groupMembers.groupId, groupId), eq(groupMembers.userId, targetUserId)));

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
    await db.delete(groups).where(eq(groups.id, groupId));
  } else {
    await db
      .delete(groupMembers)
      .where(and(eq(groupMembers.groupId, groupId), eq(groupMembers.userId, user.id)));
  }

  return c.json({ ok: true });
});

const transferSchema = z.object({ targetUserId: z.string().min(1) });
socialRoutes.post(
  '/groups/:id/transfer',
  requireAuth,
  zValidator('json', transferSchema),
  async (c) => {
    const user = c.get('user');
    if (!user) return c.json(apiError('UNAUTHORIZED', 'Oturum gerekli.'), 401);
    const groupId = c.req.param('id');
    const { targetUserId } = c.req.valid('json');
    const db = drizzle(c.env.DB);

    const group = await db.select().from(groups).where(eq(groups.id, groupId)).get();
    if (!group || group.ownerId !== user.id) {
      return c.json(apiError('FORBIDDEN', 'Yalnızca grup sahibi sahipliği devredebilir.'), 403);
    }

    await db
      .update(groupMembers)
      .set({ role: 'member' })
      .where(and(eq(groupMembers.groupId, groupId), eq(groupMembers.userId, user.id)));
    await db
      .update(groupMembers)
      .set({ role: 'owner' })
      .where(and(eq(groupMembers.groupId, groupId), eq(groupMembers.userId, targetUserId)));
    await db
      .update(groups)
      .set({ ownerId: targetUserId, updatedAt: new Date().toISOString() })
      .where(eq(groups.id, groupId));

    return c.json({ ok: true });
  },
);

socialRoutes.post(
  '/groups/:id/reactions',
  requireAuth,
  zValidator('json', reactionSchema),
  async (c) => {
    const user = c.get('user');
    if (!user) return c.json(apiError('UNAUTHORIZED', 'Oturum gerekli.'), 401);
    const groupId = c.req.param('id');
    const body = c.req.valid('json');
    const db = drizzle(c.env.DB);

    const existing = await db
      .select()
      .from(groupReactions)
      .where(
        and(
          eq(groupReactions.groupId, groupId),
          eq(groupReactions.senderUserId, user.id),
          eq(groupReactions.targetUserId, body.targetUserId),
          eq(groupReactions.habitDate, body.habitDate),
        ),
      )
      .all();

    if (existing.length >= 2) {
      return c.json(apiError('RATE_LIMITED', 'Bugünkü teşvik limitine ulaştın.'), 429);
    }

    const now = new Date().toISOString();
    await db.insert(groupReactions).values({
      id: crypto.randomUUID(),
      groupId,
      senderUserId: user.id,
      targetUserId: body.targetUserId,
      habitDate: body.habitDate,
      reactionType: body.reactionType,
      emoji: body.reactionType === 'cheer' ? '👏' : '👋',
      message: body.message,
      createdAt: now,
    });

    await db.insert(notifications).values({
      id: crypto.randomUUID(),
      userId: body.targetUserId,
      type: 'reaction',
      payloadJson: JSON.stringify({
        groupId,
        fromUsername: user.username,
        reactionType: body.reactionType,
        message: `@${user.username ?? 'üye'} sana ${body.reactionType === 'cheer' ? 'alkış' : 'dürtme'} gönderdi.`,
      }),
      createdAt: now,
    });

    return c.json({ ok: true }, 201);
  },
);

socialRoutes.post('/invites', requireAuth, zValidator('json', createInviteSchema), async (c) => {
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
  if (inv.type === 'group' && inv.groupId) {
    const g = await db.select().from(groups).where(eq(groups.id, inv.groupId)).get();
    const members = await db
      .select({ id: groupMembers.id })
      .from(groupMembers)
      .where(eq(groupMembers.groupId, inv.groupId));
    if (g) groupInfo = { id: g.id, name: g.name, memberCount: members.length };
  }

  return c.json({
    invite: {
      token: inv.token,
      type: inv.type,
      inviterUsername: inviter?.username ?? null,
      inviterDisplayName: inviter?.displayName ?? '',
      group: groupInfo,
      expiresAt: inv.expiresAt,
    },
  });
});

socialRoutes.post(
  '/invites/:token/respond',
  requireAuth,
  zValidator('json', respondSchema),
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
      await db.update(invites).set({ status: 'declined' }).where(eq(invites.id, inv.id));
      return c.json({ ok: true, status: 'declined' });
    }

    if (inv.type === 'group' && inv.groupId) {
      const existing = await db
        .select()
        .from(groupMembers)
        .where(and(eq(groupMembers.groupId, inv.groupId), eq(groupMembers.userId, user.id)))
        .get();
      if (!existing) {
        await db.insert(groupMembers).values({
          id: crypto.randomUUID(),
          groupId: inv.groupId,
          userId: user.id,
          role: 'member',
          joinedAt: now,
        });
      }
      return c.json({ ok: true, status: 'accepted', groupId: inv.groupId });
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

socialRoutes.get('/notifications/recent', requireAuth, async (c) => {
  const user = c.get('user');
  if (!user) return c.json(apiError('UNAUTHORIZED', 'Oturum gerekli.'), 401);
  const db = drizzle(c.env.DB);
  const rows = await db
    .select()
    .from(notifications)
    .where(eq(notifications.userId, user.id))
    .orderBy(desc(notifications.createdAt))
    .limit(50);
  return c.json({ notifications: rows });
});
