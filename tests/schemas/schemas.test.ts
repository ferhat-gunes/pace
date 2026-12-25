import { createHabitSchema, paceBackupSchema, usernameSchema } from '@shared/schemas';
import { describe, expect, it } from 'vitest';

describe('shared zod schemas', () => {
  it('validates habit creation with Turkish error messages', () => {
    const bad = createHabitSchema.safeParse({ name: '   ' });
    expect(bad.success).toBe(false);
    if (!bad.success) {
      expect(bad.error.issues[0]?.message).toContain('boş bırakılamaz');
    }

    const ok = createHabitSchema.safeParse({ name: 'Kitap Oku', target: 20, tracking: 'quantity' });
    expect(ok.success).toBe(true);
  });

  it('enforces @username format', () => {
    expect(usernameSchema.safeParse('ab').success).toBe(false);
    expect(usernameSchema.safeParse('pace_user01').success).toBe(true);
  });

  it('validates backup schema', () => {
    const res = paceBackupSchema.safeParse({
      version: 2,
      exportedAt: '2026-12-25T10:00:00Z',
      preferences: { weekStart: 1 },
      habits: [],
      checkins: [],
    });
    expect(res.success).toBe(true);
  });
});
