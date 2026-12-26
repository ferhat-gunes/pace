import { integer, real, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

export const users = sqliteTable('users', {
  id: text('id').primaryKey(),
  email: text('email').notNull().unique(),
  username: text('username').unique(),
  usernameChangedAt: text('username_changed_at'),
  hasPassword: integer('has_password').notNull().default(1),
  displayName: text('display_name').notNull().default(''),
  weekStart: integer('week_start').notNull().default(1),
  timezone: text('timezone').notNull().default('Europe/Istanbul'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const authOtps = sqliteTable('auth_otps', {
  id: text('id').primaryKey(),
  email: text('email').notNull(),
  codeHash: text('code_hash').notNull(),
  purpose: text('purpose').notNull().default('login'),
  attempts: integer('attempts').notNull().default(0),
  expiresAt: text('expires_at').notNull(),
  usedAt: text('used_at'),
  createdAt: text('created_at').notNull(),
});

export const credentials = sqliteTable('credentials', {
  userId: text('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  passwordHash: text('password_hash').notNull(),
  salt: text('salt').notNull(),
  iterations: integer('iterations').notNull().default(100000),
  recoveryHash: text('recovery_hash').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const sessions = sqliteTable('sessions', {
  id: text('id').primaryKey(),
  userId: text('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  tokenHash: text('token_hash').notNull().unique(),
  createdAt: text('created_at').notNull(),
  expiresAt: text('expires_at').notNull(),
});

export const rateLimits = sqliteTable('rate_limits', {
  keyHash: text('key_hash').primaryKey(),
  windowStart: integer('window_start').notNull(),
  count: integer('count').notNull(),
});

export const userPrivacySettings = sqliteTable('user_privacy_settings', {
  userId: text('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  profileVisibility: text('profile_visibility').notNull().default('friends'),
  allowFriendRequests: text('allow_friend_requests').notNull().default('everyone'),
  allowGroupInvites: text('allow_group_invites').notNull().default('everyone'),
  blockedUserIdsJson: text('blocked_user_ids_json').notNull().default('[]'),
  updatedAt: text('updated_at').notNull(),
});

export const groups = sqliteTable('groups', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  description: text('description').notNull().default(''),
  ownerId: text('owner_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const groupMembers = sqliteTable(
  'group_members',
  {
    id: text('id').primaryKey(),
    groupId: text('group_id')
      .notNull()
      .references(() => groups.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: text('role').notNull().default('member'),
    joinedAt: text('joined_at').notNull(),
  },
  (table) => [uniqueIndex('group_members_group_user_idx').on(table.groupId, table.userId)],
);

export const habits = sqliteTable('habits', {
  id: text('id').primaryKey(),
  userId: text('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  groupId: text('group_id').references(() => groups.id, { onDelete: 'set null' }),
  name: text('name').notNull(),
  tracking: text('tracking').notNull(),
  direction: text('direction').notNull().default('at_least'),
  unit: text('unit').notNull().default(''),
  target: real('target').notNull().default(1),
  scheduleType: text('schedule_type').notNull().default('daily'),
  scheduleDays: text('schedule_days').notNull().default('[]'),
  timesPerWeek: integer('times_per_week'),
  reminderTime: text('reminder_time'),
  startDate: text('start_date').notNull(),
  paused: integer('paused').notNull().default(0),
  archivedAt: text('archived_at'),
  progressionJson: text('progression_json'),
  birikenEnabled: integer('biriken_enabled').notNull().default(0),
  birikenCapMult: real('biriken_cap_mult').notNull().default(2),
  birikenResetAt: text('biriken_reset_at'),
  templateHabitId: text('template_habit_id'),
  joinedDate: text('joined_date'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const habitVersions = sqliteTable(
  'habit_versions',
  {
    id: text('id').primaryKey(),
    habitId: text('habit_id')
      .notNull()
      .references(() => habits.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    effectiveFrom: text('effective_from').notNull(),
    settingsJson: text('settings_json').notNull(),
    createdAt: text('created_at').notNull(),
  },
  (table) => [
    uniqueIndex('habit_versions_habit_effective_idx').on(table.habitId, table.effectiveFrom),
  ],
);

export const checkins = sqliteTable(
  'checkins',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    habitId: text('habit_id')
      .notNull()
      .references(() => habits.id, { onDelete: 'cascade' }),
    habitDate: text('habit_date').notNull(),
    value: real('value').notNull(),
    revision: integer('revision').notNull().default(1),
    note: text('note').notNull().default(''),
    idempotencyKey: text('idempotency_key').notNull(),
    deleted: integer('deleted').notNull().default(0),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [
    uniqueIndex('checkins_user_habit_date_idx').on(table.userId, table.habitId, table.habitDate),
    uniqueIndex('checkins_user_idem_idx').on(table.userId, table.idempotencyKey),
  ],
);

export const friendships = sqliteTable(
  'friendships',
  {
    id: text('id').primaryKey(),
    requesterId: text('requester_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    addresseeId: text('addressee_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    status: text('status').notNull().default('pending'),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [uniqueIndex('friendships_pair_idx').on(table.requesterId, table.addresseeId)],
);

export const invites = sqliteTable('invites', {
  id: text('id').primaryKey(),
  type: text('type').notNull(),
  groupId: text('group_id').references(() => groups.id, { onDelete: 'cascade' }),
  inviterId: text('inviter_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  token: text('token').notNull().unique(),
  status: text('status').notNull().default('pending'),
  expiresAt: text('expires_at').notNull(),
  createdAt: text('created_at').notNull(),
});

export const groupReactions = sqliteTable('group_reactions', {
  id: text('id').primaryKey(),
  groupId: text('group_id')
    .notNull()
    .references(() => groups.id, { onDelete: 'cascade' }),
  senderUserId: text('sender_user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  targetUserId: text('target_user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  habitDate: text('habit_date').notNull(),
  reactionType: text('reaction_type').notNull(),
  emoji: text('emoji').notNull().default('👏'),
  message: text('message').notNull().default(''),
  readAt: text('read_at'),
  createdAt: text('created_at').notNull(),
});

export const notifications = sqliteTable('notifications', {
  id: text('id').primaryKey(),
  userId: text('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  type: text('type').notNull(),
  payloadJson: text('payload_json').notNull().default('{}'),
  readAt: text('read_at'),
  createdAt: text('created_at').notNull(),
});

export const notificationPreferences = sqliteTable('notification_preferences', {
  userId: text('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  timezone: text('timezone').notNull().default('Europe/Istanbul'),
  reminderTime: text('reminder_time').notNull().default('20:00'),
  quietStart: text('quiet_start').notNull().default('22:00'),
  quietEnd: text('quiet_end').notNull().default('08:30'),
  dailyEnabled: integer('daily_enabled').notNull().default(1),
  socialEnabled: integer('social_enabled').notNull().default(1),
  lastSentDate: text('last_sent_date'),
  updatedAt: text('updated_at').notNull(),
});

export const pushSubscriptions = sqliteTable('push_subscriptions', {
  id: text('id').primaryKey(),
  userId: text('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  endpoint: text('endpoint').notNull().unique(),
  p256dh: text('p256dh').notNull(),
  auth: text('auth').notNull(),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const nativePushTokens = sqliteTable('native_push_tokens', {
  id: text('id').primaryKey(),
  userId: text('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  expoPushToken: text('expo_push_token').notNull().unique(),
  platform: text('platform').notNull(),
  deviceId: text('device_id').notNull().default(''),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});
