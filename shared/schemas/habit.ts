import { z } from 'zod';

export const dateKeySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Tarih YYYY-AA-GG formatında olmalıdır.');

export const timeHHMMSchema = z
  .string()
  .regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/, 'Saat SS:DD formatında olmalıdır.');

export const habitTrackingSchema = z.enum(['check', 'quantity']);
export const habitDirectionSchema = z.enum(['at_least', 'at_most']);

export const habitScheduleSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('daily'),
  }),
  z.object({
    type: z.literal('weekdays'),
    days: z.array(z.number().int().min(0).max(6)).min(1, 'En az bir gün seçmelisin.'),
  }),
  z.object({
    type: z.literal('weekly_quota'),
    timesPerWeek: z.number().int().min(1).max(6),
  }),
]);

export const createHabitSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Alışkanlık adı boş bırakılamaz.')
    .max(60, 'Alışkanlık adı en fazla 60 karakter olabilir.'),
  tracking: habitTrackingSchema.default('check'),
  direction: habitDirectionSchema.default('at_least'),
  unit: z.string().trim().max(20, 'Birim en fazla 20 karakter olabilir.').default(''),
  target: z
    .number()
    .positive('Hedef 0’dan büyük olmalıdır.')
    .max(1_000_000, 'Hedef en fazla 1.000.000 olabilir.')
    .default(1),
  schedule: habitScheduleSchema.default({ type: 'daily' }),
  reminderTime: timeHHMMSchema.nullable().optional(),
  groupId: z.string().min(1).nullable().optional(),
  startDate: dateKeySchema.optional(),
});

export const updateHabitSchema = createHabitSchema.partial().extend({
  paused: z.boolean().optional(),
  archivedAt: z.string().nullable().optional(),
  effectiveFrom: dateKeySchema.optional(),
});

export const habitVersionSettingsSchema = z.object({
  name: z.string().min(1).max(60),
  tracking: habitTrackingSchema,
  direction: habitDirectionSchema,
  unit: z.string().max(20),
  target: z.number().positive(),
  schedule: habitScheduleSchema,
  reminderTime: timeHHMMSchema.nullable().optional(),
  paused: z.boolean(),
  archivedAt: z.string().nullable(),
});

export const habitVersionSchema = z.object({
  id: z.string(),
  habitId: z.string(),
  effectiveFrom: dateKeySchema,
  settings: habitVersionSettingsSchema,
  createdAt: z.string(),
});

export const habitSchema = z.object({
  id: z.string(),
  userId: z.string(),
  groupId: z.string().nullable().default(null),
  name: z.string().min(1).max(60),
  tracking: habitTrackingSchema,
  direction: habitDirectionSchema,
  unit: z.string().max(20),
  target: z.number().positive(),
  schedule: habitScheduleSchema,
  reminderTime: timeHHMMSchema.nullable().default(null),
  startDate: dateKeySchema,
  paused: z.boolean().default(false),
  archivedAt: z.string().nullable().default(null),
  versions: z.array(habitVersionSchema).default([]),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const checkinSchema = z.object({
  id: z.string(),
  userId: z.string(),
  habitId: z.string(),
  habitDate: dateKeySchema,
  value: z.number().min(0, 'Değer negatif olamaz.').max(1_000_000),
  revision: z.number().int().min(1),
  note: z.string().max(280).default(''),
  idempotencyKey: z.string().min(1),
  deleted: z.boolean().default(false),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const upsertCheckinSchema = z.object({
  value: z.number().min(0, 'Değer negatif olamaz.').max(1_000_000),
  note: z.string().max(280).optional(),
  expectedRevision: z.number().int().min(0).optional(),
  idempotencyKey: z.string().min(6).max(120),
  deleted: z.boolean().optional(),
});

export type HabitTracking = z.infer<typeof habitTrackingSchema>;
export type HabitDirection = z.infer<typeof habitDirectionSchema>;
export type HabitSchedule = z.infer<typeof habitScheduleSchema>;
export type CreateHabitInput = z.infer<typeof createHabitSchema>;
export type UpdateHabitInput = z.infer<typeof updateHabitSchema>;
export type HabitVersionSettings = z.infer<typeof habitVersionSettingsSchema>;
export type HabitVersion = z.infer<typeof habitVersionSchema>;
export type Habit = z.infer<typeof habitSchema>;
export type Checkin = z.infer<typeof checkinSchema>;
export type UpsertCheckinInput = z.infer<typeof upsertCheckinSchema>;
