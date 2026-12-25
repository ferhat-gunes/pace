import { z } from 'zod';
import { checkinSchema, habitSchema } from './habit';

export const BACKUP_LIMITS = {
  maxHabits: 200,
  maxCheckins: 50_000,
} as const;

export const paceBackupSchema = z.object({
  version: z.literal(2),
  exportedAt: z.string(),
  preferences: z
    .object({
      weekStart: z.union([z.literal(0), z.literal(1)]).default(1),
    })
    .default({ weekStart: 1 }),
  habits: z.array(habitSchema).max(BACKUP_LIMITS.maxHabits),
  checkins: z.array(checkinSchema).max(BACKUP_LIMITS.maxCheckins),
});

export type PaceBackup = z.infer<typeof paceBackupSchema>;
