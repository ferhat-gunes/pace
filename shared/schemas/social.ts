import { z } from 'zod';
import { dateKeySchema } from './habit';

export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(
    /^[a-z0-9_]{3,24}$/,
    'Kullanıcı adı 3-24 karakter arasında olmalı; yalnızca küçük harf, rakam ve alt çizgi (_) içermelidir.',
  );

export const createGroupSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Grup adı boş bırakılamaz.')
    .max(60, 'Grup adı en fazla 60 karakter olabilir.'),
  description: z.string().trim().max(280, 'Açıklama en fazla 280 karakter olabilir.').default(''),
});

export const createInviteSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('friend'),
  }),
  z.object({
    type: z.literal('group'),
    groupId: z.string().min(1),
  }),
]);

export const reactionSchema = z.object({
  targetUserId: z.string().min(1),
  habitDate: dateKeySchema,
  reactionType: z.enum(['cheer', 'nudge']),
  message: z.string().trim().max(160).default(''),
});

export const privacySettingsSchema = z.object({
  profileVisibility: z.enum(['friends', 'private']).default('friends'),
  allowFriendRequests: z.enum(['everyone', 'nobody']).default('everyone'),
  allowGroupInvites: z.enum(['everyone', 'friends', 'nobody']).default('everyone'),
});

export type CreateGroupInput = z.infer<typeof createGroupSchema>;
export type CreateInviteInput = z.infer<typeof createInviteSchema>;
export type ReactionInput = z.infer<typeof reactionSchema>;
export type PrivacySettings = z.infer<typeof privacySettingsSchema>;
