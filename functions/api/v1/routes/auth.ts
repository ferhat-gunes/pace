import { zValidator } from '@hono/zod-validator';
import {
  loginSchema,
  passwordSchema,
  recoverPasswordSchema,
  registerSchema,
} from '@shared/schemas';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/d1';
import { Hono } from 'hono';
import { z } from 'zod';
import {
  credentials,
  notificationPreferences,
  sessions,
  userPrivacySettings,
  users,
} from '../../../db/schema';
import {
  buildClearSessionCookie,
  buildSessionCookie,
  checkRateLimit,
  derivePasswordHash,
  generateRecoveryCode,
  getAuthSecret,
  hashRecoveryCode,
  randomTokenHex,
  readSessionToken,
  requireAuth,
  sha256Hex,
  timingSafeEqualStr,
} from '../middleware';
import { type AppBindings, apiError } from '../types';

export const authRoutes = new Hono<AppBindings>();

authRoutes.get('/capabilities', (c) =>
  c.json({
    version: 2,
    pushEnabled: Boolean(c.env?.VAPID_PUBLIC_KEY),
  }),
);

authRoutes.get('/me', (c) => {
  return c.json({ user: c.get('user') });
});

authRoutes.post('/register', zValidator('json', registerSchema), async (c) => {
  const { email, password } = c.req.valid('json');
  const ip = c.req.header('CF-Connecting-IP') || 'unknown';
  if (
    !(await checkRateLimit(c, `reg:ip:${ip}`, 25)) ||
    !(await checkRateLimit(c, `reg:email:${email}`, 10))
  ) {
    return c.json(
      apiError('RATE_LIMITED', 'Çok fazla deneme yapıldı. 15 dakika sonra yeniden dene.'),
      429,
    );
  }

  const db = drizzle(c.env.DB);
  const existing = await db.select().from(users).where(eq(users.email, email)).get();
  if (existing) {
    return c.json(
      apiError('EMAIL_TAKEN', 'Bu e-posta adresi zaten kayıtlı. Giriş yapmayı dene.'),
      409,
    );
  }

  const secret = getAuthSecret(c.env);
  const userId = crypto.randomUUID();
  const salt = randomTokenHex(16);
  const iterations = 100_000;
  const passwordHash = await derivePasswordHash(password, salt, iterations);
  const recoveryCode = generateRecoveryCode();
  const recoveryHash = await hashRecoveryCode(secret, email, recoveryCode);
  const now = new Date().toISOString();

  await db.insert(users).values({
    id: userId,
    email,
    username: null,
    displayName: '',
    weekStart: 1,
    timezone: 'Europe/Istanbul',
    createdAt: now,
    updatedAt: now,
  });

  await db.insert(credentials).values({
    userId,
    passwordHash,
    salt,
    iterations,
    recoveryHash,
    updatedAt: now,
  });

  await db.insert(userPrivacySettings).values({
    userId,
    profileVisibility: 'friends',
    allowFriendRequests: 'everyone',
    allowGroupInvites: 'everyone',
    blockedUserIdsJson: '[]',
    updatedAt: now,
  });

  await db.insert(notificationPreferences).values({
    userId,
    timezone: 'Europe/Istanbul',
    reminderTime: '20:00',
    quietStart: '22:00',
    quietEnd: '08:30',
    dailyEnabled: 1,
    socialEnabled: 1,
    updatedAt: now,
  });

  const token = randomTokenHex(32);
  const tokenHash = await sha256Hex(token);
  const expiresAt = new Date(Date.now() + 30 * 86_400_000).toISOString();
  await db.insert(sessions).values({
    id: crypto.randomUUID(),
    userId,
    tokenHash,
    createdAt: now,
    expiresAt,
  });

  c.header('Set-Cookie', buildSessionCookie(c.req.raw, token));
  return c.json(
    {
      user: {
        id: userId,
        email,
        username: null,
        displayName: '',
        weekStart: 1,
        timezone: 'Europe/Istanbul',
      },
      recoveryCode,
    },
    201,
  );
});

authRoutes.post('/login', zValidator('json', loginSchema), async (c) => {
  const { email, password } = c.req.valid('json');
  const ip = c.req.header('CF-Connecting-IP') || 'unknown';
  if (
    !(await checkRateLimit(c, `login:ip:${ip}`, 25)) ||
    !(await checkRateLimit(c, `login:email:${email}`, 10))
  ) {
    return c.json(
      apiError('RATE_LIMITED', 'Çok fazla deneme yapıldı. 15 dakika sonra yeniden dene.'),
      429,
    );
  }

  const db = drizzle(c.env.DB);
  const row = await db
    .select({
      id: users.id,
      email: users.email,
      username: users.username,
      displayName: users.displayName,
      weekStart: users.weekStart,
      timezone: users.timezone,
      passwordHash: credentials.passwordHash,
      salt: credentials.salt,
      iterations: credentials.iterations,
    })
    .from(users)
    .innerJoin(credentials, eq(credentials.userId, users.id))
    .where(eq(users.email, email))
    .get();

  const derived = await derivePasswordHash(
    password,
    row?.salt ?? '00000000000000000000000000000000',
    row?.iterations ?? 100_000,
  );
  if (!row || !timingSafeEqualStr(derived, row.passwordHash)) {
    return c.json(apiError('INVALID_CREDENTIALS', 'E-posta veya şifre hatalı.'), 401);
  }

  const token = randomTokenHex(32);
  const tokenHash = await sha256Hex(token);
  const now = new Date().toISOString();
  const expiresAt = new Date(Date.now() + 30 * 86_400_000).toISOString();

  await db.insert(sessions).values({
    id: crypto.randomUUID(),
    userId: row.id,
    tokenHash,
    createdAt: now,
    expiresAt,
  });

  c.header('Set-Cookie', buildSessionCookie(c.req.raw, token));
  return c.json({
    user: {
      id: row.id,
      email: row.email,
      username: row.username ?? null,
      displayName: row.displayName ?? '',
      weekStart: row.weekStart === 0 ? 0 : 1,
      timezone: row.timezone || 'Europe/Istanbul',
    },
  });
});

authRoutes.post('/logout', async (c) => {
  const token = readSessionToken(c.req.raw);
  if (token && c.env?.DB) {
    const db = drizzle(c.env.DB);
    const tokenHash = await sha256Hex(token);
    await db.delete(sessions).where(eq(sessions.tokenHash, tokenHash));
  }
  c.header('Set-Cookie', buildClearSessionCookie(c.req.raw));
  return c.json({ ok: true });
});

authRoutes.post('/logout-all', requireAuth, async (c) => {
  const user = c.get('user');
  if (!user) return c.json(apiError('UNAUTHORIZED', 'Oturum bulunamadı.'), 401);
  const db = drizzle(c.env.DB);
  await db.delete(sessions).where(eq(sessions.userId, user.id));
  c.header('Set-Cookie', buildClearSessionCookie(c.req.raw));
  return c.json({ ok: true });
});

authRoutes.post('/recover', zValidator('json', recoverPasswordSchema), async (c) => {
  const { email, recoveryCode, newPassword } = c.req.valid('json');
  const ip = c.req.header('CF-Connecting-IP') || 'unknown';
  if (
    !(await checkRateLimit(c, `rec:ip:${ip}`, 20)) ||
    !(await checkRateLimit(c, `rec:email:${email}`, 8))
  ) {
    return c.json(
      apiError('RATE_LIMITED', 'Çok fazla deneme yapıldı. 15 dakika sonra yeniden dene.'),
      429,
    );
  }

  const db = drizzle(c.env.DB);
  const row = await db
    .select({
      id: users.id,
      email: users.email,
      username: users.username,
      displayName: users.displayName,
      weekStart: users.weekStart,
      timezone: users.timezone,
      recoveryHash: credentials.recoveryHash,
    })
    .from(users)
    .innerJoin(credentials, eq(credentials.userId, users.id))
    .where(eq(users.email, email))
    .get();

  const secret = getAuthSecret(c.env);
  const expectedHash = await hashRecoveryCode(secret, email, recoveryCode);
  if (!row || !timingSafeEqualStr(expectedHash, row.recoveryHash)) {
    return c.json(apiError('INVALID_RECOVERY_CODE', 'E-posta veya kurtarma kodu hatalı.'), 401);
  }

  const salt = randomTokenHex(16);
  const iterations = 100_000;
  const passwordHash = await derivePasswordHash(newPassword, salt, iterations);
  const nextRecoveryCode = generateRecoveryCode();
  const nextRecoveryHash = await hashRecoveryCode(secret, email, nextRecoveryCode);
  const now = new Date().toISOString();

  await db.delete(sessions).where(eq(sessions.userId, row.id));
  await db
    .update(credentials)
    .set({ passwordHash, salt, iterations, recoveryHash: nextRecoveryHash, updatedAt: now })
    .where(eq(credentials.userId, row.id));

  const token = randomTokenHex(32);
  const tokenHash = await sha256Hex(token);
  const expiresAt = new Date(Date.now() + 30 * 86_400_000).toISOString();
  await db.insert(sessions).values({
    id: crypto.randomUUID(),
    userId: row.id,
    tokenHash,
    createdAt: now,
    expiresAt,
  });

  c.header('Set-Cookie', buildSessionCookie(c.req.raw, token));
  return c.json({
    user: {
      id: row.id,
      email: row.email,
      username: row.username ?? null,
      displayName: row.displayName ?? '',
      weekStart: row.weekStart === 0 ? 0 : 1,
      timezone: row.timezone || 'Europe/Istanbul',
    },
    recoveryCode: nextRecoveryCode,
  });
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Mevcut şifreni gir.'),
  newPassword: passwordSchema,
});

authRoutes.post('/password', requireAuth, zValidator('json', changePasswordSchema), async (c) => {
  const user = c.get('user');
  if (!user) return c.json(apiError('UNAUTHORIZED', 'Oturum bulunamadı.'), 401);
  const { currentPassword, newPassword } = c.req.valid('json');
  const db = drizzle(c.env.DB);
  const cred = await db.select().from(credentials).where(eq(credentials.userId, user.id)).get();
  if (!cred) {
    return c.json(apiError('NOT_FOUND', 'Kimlik bilgisi bulunamadı.'), 404);
  }
  const curHash = await derivePasswordHash(currentPassword, cred.salt, cred.iterations);
  if (!timingSafeEqualStr(curHash, cred.passwordHash)) {
    return c.json(apiError('INVALID_CREDENTIALS', 'Mevcut şifren hatalı.'), 401);
  }
  const salt = randomTokenHex(16);
  const passwordHash = await derivePasswordHash(newPassword, salt, 100_000);
  await db
    .update(credentials)
    .set({ passwordHash, salt, iterations: 100_000, updatedAt: new Date().toISOString() })
    .where(eq(credentials.userId, user.id));
  return c.json({ ok: true });
});

const passwordConfirmSchema = z.object({
  password: z.string().min(1, 'Şifreni gir.'),
});

authRoutes.post(
  '/recovery-code',
  requireAuth,
  zValidator('json', passwordConfirmSchema),
  async (c) => {
    const user = c.get('user');
    if (!user) return c.json(apiError('UNAUTHORIZED', 'Oturum bulunamadı.'), 401);
    const { password } = c.req.valid('json');
    const db = drizzle(c.env.DB);
    const cred = await db.select().from(credentials).where(eq(credentials.userId, user.id)).get();
    if (!cred) return c.json(apiError('NOT_FOUND', 'Kimlik bilgisi bulunamadı.'), 404);

    const hash = await derivePasswordHash(password, cred.salt, cred.iterations);
    if (!timingSafeEqualStr(hash, cred.passwordHash)) {
      return c.json(apiError('INVALID_CREDENTIALS', 'Şifren doğrulanamadı.'), 401);
    }

    const recoveryCode = generateRecoveryCode();
    const recoveryHash = await hashRecoveryCode(getAuthSecret(c.env), user.email, recoveryCode);
    await db
      .update(credentials)
      .set({ recoveryHash, updatedAt: new Date().toISOString() })
      .where(eq(credentials.userId, user.id));
    return c.json({ recoveryCode });
  },
);

authRoutes.delete('/account', requireAuth, zValidator('json', passwordConfirmSchema), async (c) => {
  const user = c.get('user');
  if (!user) return c.json(apiError('UNAUTHORIZED', 'Oturum bulunamadı.'), 401);
  const { password } = c.req.valid('json');
  const db = drizzle(c.env.DB);
  const cred = await db.select().from(credentials).where(eq(credentials.userId, user.id)).get();
  if (!cred) return c.json(apiError('NOT_FOUND', 'Kimlik bilgisi bulunamadı.'), 404);

  const hash = await derivePasswordHash(password, cred.salt, cred.iterations);
  if (!timingSafeEqualStr(hash, cred.passwordHash)) {
    return c.json(apiError('INVALID_CREDENTIALS', 'Şifren doğrulanamadı.'), 401);
  }

  await db.delete(users).where(eq(users.id, user.id));
  c.header('Set-Cookie', buildClearSessionCookie(c.req.raw));
  return c.json({ ok: true });
});
