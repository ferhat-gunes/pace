import {
  type AuthUser,
  deleteAccountSchema,
  loginSchema,
  otpRequestSchema,
  otpVerifySchema,
  recoverPasswordSchema,
  registerSchema,
  setPasswordSchema,
} from '@shared/schemas';
import { and, desc, eq, gt, isNull, ne } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/d1';
import { Hono } from 'hono';
import { z } from 'zod';
import {
  authOtps,
  credentials,
  groupMembers,
  groups,
  notificationPreferences,
  sessions,
  userPrivacySettings,
  users,
} from '../../../db/schema';
import { sendOtpEmail } from '../../../lib/mailer';
import {
  buildClearSessionCookie,
  buildSessionCookie,
  checkRateLimit,
  clientIpKey,
  derivePasswordHash,
  generateRecoveryCode,
  getAuthSecret,
  hashRecoveryCode,
  isLocalRequest,
  randomTokenHex,
  readSessionToken,
  requireAuth,
  sha256Hex,
  timingSafeEqualStr,
  validateJson,
} from '../middleware';
import { type AppBindings, apiError } from '../types';

export const authRoutes = new Hono<AppBindings>();

function toAuthUser(row: {
  id: string;
  email: string;
  username: string | null;
  usernameChangedAt?: string | null;
  hasPassword?: number | boolean | null;
  displayName?: string | null;
  weekStart?: number | null;
  timezone?: string | null;
}): AuthUser {
  return {
    id: row.id,
    email: row.email,
    username: row.username ?? null,
    usernameChangedAt: row.usernameChangedAt ?? null,
    hasPassword: Boolean(row.hasPassword),
    displayName: row.displayName ?? '',
    weekStart: row.weekStart === 0 ? 0 : 1,
    timezone: row.timezone || 'Europe/Istanbul',
  };
}

function generateOtpCode(): string {
  const arr = crypto.getRandomValues(new Uint32Array(1));
  return String((arr[0] ?? 0) % 1_000_000).padStart(6, '0');
}

function randomDigits(maxExclusive: number): number {
  const arr = crypto.getRandomValues(new Uint32Array(1));
  return (arr[0] ?? 0) % maxExclusive;
}

async function generateUniqueUsername(
  db: ReturnType<typeof drizzle>,
  email: string,
): Promise<string> {
  const local = (email.split('@')[0] ?? 'pace')
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');
  const base = (local.length >= 3 ? local : `pace_${local || 'u'}`).slice(0, 18);

  const existingBase = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.username, base))
    .get();
  if (!existingBase) return base;

  for (let i = 0; i < 8; i++) {
    const suffix = String(100 + randomDigits(9000));
    const candidate = `${base.slice(0, 19)}_${suffix}`;
    const taken = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.username, candidate))
      .get();
    if (!taken) return candidate;
  }
  return `pace_${randomTokenHex(4)}`;
}

async function hashOtpCode(secret: string, email: string, purpose: string, code: string) {
  return sha256Hex(`${secret}:otp:${purpose}:${email.toLowerCase()}:${code}`);
}

async function verifyOtpAttempt(
  db: ReturnType<typeof drizzle>,
  secret: string,
  email: string,
  purpose: 'login' | 'delete_account',
  code: string,
  now: string,
): Promise<{ ok: true } | { ok: false; message: string }> {
  const otpRow = await db
    .select()
    .from(authOtps)
    .where(
      and(
        eq(authOtps.email, email),
        eq(authOtps.purpose, purpose),
        isNull(authOtps.usedAt),
        gt(authOtps.expiresAt, now),
      ),
    )
    .orderBy(desc(authOtps.createdAt))
    .get();

  if (!otpRow || otpRow.attempts >= 5) {
    return { ok: false, message: 'Doğrulama kodu geçersiz veya süresi dolmuş.' };
  }

  const expectedHash = await hashOtpCode(secret, email, purpose, code);
  if (!timingSafeEqualStr(expectedHash, otpRow.codeHash)) {
    const nextAttempts = otpRow.attempts + 1;
    await db
      .update(authOtps)
      .set({
        attempts: nextAttempts,
        ...(nextAttempts >= 5 ? { usedAt: now } : {}),
      })
      .where(eq(authOtps.id, otpRow.id));
    return { ok: false, message: 'Doğrulama kodu hatalı.' };
  }

  await db.update(authOtps).set({ usedAt: now }).where(eq(authOtps.id, otpRow.id));
  return { ok: true };
}

authRoutes.get('/capabilities', (c) =>
  c.json({
    version: 2,
    pushEnabled: Boolean(c.env?.VAPID_PUBLIC_KEY),
  }),
);

authRoutes.get('/me', (c) => {
  return c.json({ user: c.get('user') });
});

authRoutes.post('/register', validateJson(registerSchema), async (c) => {
  const { email, password } = c.req.valid('json');
  const ip = clientIpKey(c);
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

  const secret = getAuthSecret(c.env, c.req.raw);
  const userId = crypto.randomUUID();
  const salt = randomTokenHex(16);
  const iterations = 100_000;
  const passwordHash = await derivePasswordHash(password, salt, iterations);
  const recoveryCode = generateRecoveryCode();
  const recoveryHash = await hashRecoveryCode(secret, email, recoveryCode);
  const autoUsername = await generateUniqueUsername(db, email);
  const now = new Date().toISOString();
  const token = randomTokenHex(32);
  const tokenHash = await sha256Hex(token);
  const expiresAt = new Date(Date.now() + 30 * 86_400_000).toISOString();

  await db.batch([
    db.insert(users).values({
      id: userId,
      email,
      username: autoUsername,
      usernameChangedAt: null,
      hasPassword: 1,
      displayName: '',
      weekStart: 1,
      timezone: 'Europe/Istanbul',
      createdAt: now,
      updatedAt: now,
    }),
    db.insert(credentials).values({
      userId,
      passwordHash,
      salt,
      iterations,
      recoveryHash,
      updatedAt: now,
    }),
    db.insert(userPrivacySettings).values({
      userId,
      profileVisibility: 'friends',
      allowFriendRequests: 'everyone',
      allowGroupInvites: 'everyone',
      blockedUserIdsJson: '[]',
      updatedAt: now,
    }),
    db.insert(notificationPreferences).values({
      userId,
      timezone: 'Europe/Istanbul',
      reminderTime: '20:00',
      quietStart: '22:00',
      quietEnd: '08:30',
      dailyEnabled: 1,
      socialEnabled: 1,
      updatedAt: now,
    }),
    db.insert(sessions).values({
      id: crypto.randomUUID(),
      userId,
      tokenHash,
      createdAt: now,
      expiresAt,
    }),
  ]);

  c.header('Set-Cookie', buildSessionCookie(c.req.raw, token));
  return c.json(
    {
      user: toAuthUser({
        id: userId,
        email,
        username: autoUsername,
        usernameChangedAt: null,
        hasPassword: 1,
        displayName: '',
        weekStart: 1,
        timezone: 'Europe/Istanbul',
      }),
      recoveryCode,
    },
    201,
  );
});

authRoutes.post('/otp/request', validateJson(otpRequestSchema), async (c) => {
  const { email, purpose } = c.req.valid('json');
  if (purpose === 'delete_account') {
    const authed = c.get('user');
    if (!authed) {
      return c.json(apiError('UNAUTHORIZED', 'Bu işlem için oturum açmalısın.'), 401);
    }
    if (authed.email.toLowerCase() !== email.toLowerCase()) {
      return c.json(
        apiError('FORBIDDEN', 'Yalnızca kendi e-posta adresine kod isteyebilirsin.'),
        403,
      );
    }
  }

  const ip = clientIpKey(c);
  if (
    !(await checkRateLimit(c, `otp:ip:${ip}`, 20)) ||
    !(await checkRateLimit(c, `otp:email:${email}`, 8))
  ) {
    return c.json(
      apiError('RATE_LIMITED', 'Çok fazla deneme yapıldı. 15 dakika sonra yeniden dene.'),
      429,
    );
  }

  const db = drizzle(c.env.DB);
  const latest = await db
    .select({ createdAt: authOtps.createdAt })
    .from(authOtps)
    .where(and(eq(authOtps.email, email), eq(authOtps.purpose, purpose), isNull(authOtps.usedAt)))
    .orderBy(desc(authOtps.createdAt))
    .get();

  if (latest) {
    const elapsedSec = (Date.now() - new Date(latest.createdAt).getTime()) / 1000;
    if (elapsedSec < 60) {
      return c.json(
        apiError(
          'OTP_COOLDOWN',
          `Yeni kod istemek için ${Math.ceil(60 - elapsedSec)} saniye bekle.`,
        ),
        429,
      );
    }
  }

  const code = generateOtpCode();
  const secret = getAuthSecret(c.env, c.req.raw);
  const codeHash = await hashOtpCode(secret, email, purpose, code);
  const now = new Date().toISOString();
  const expiresAt = new Date(Date.now() + 10 * 60_000).toISOString();
  const otpId = crypto.randomUUID();

  // Invalidate prior unused OTPs for this (email, purpose) so attempts cannot stack
  await db.batch([
    db
      .update(authOtps)
      .set({ usedAt: now })
      .where(
        and(eq(authOtps.email, email), eq(authOtps.purpose, purpose), isNull(authOtps.usedAt)),
      ),
    db.insert(authOtps).values({
      id: otpId,
      email,
      codeHash,
      purpose,
      attempts: 0,
      expiresAt,
      usedAt: null,
      createdAt: now,
    }),
  ]);

  try {
    const sent = await sendOtpEmail(c.env, email, code, purpose, isLocalRequest(c.req.raw));
    return c.json({
      ok: true,
      cooldownSec: 60,
      ...(sent.devCode ? { devCode: sent.devCode } : {}),
    });
  } catch {
    await db.delete(authOtps).where(eq(authOtps.id, otpId));
    return c.json(
      apiError('EMAIL_UNAVAILABLE', 'Doğrulama e-postası şu anda gönderilemiyor.'),
      503,
    );
  }
});

authRoutes.post('/otp/verify', validateJson(otpVerifySchema), async (c) => {
  const { email, code } = c.req.valid('json');
  const ip = clientIpKey(c);
  if (
    !(await checkRateLimit(c, `otp-ver:ip:${ip}`, 30)) ||
    !(await checkRateLimit(c, `otp-ver:email:${email}`, 12))
  ) {
    return c.json(
      apiError('RATE_LIMITED', 'Çok fazla deneme yapıldı. 15 dakika sonra yeniden dene.'),
      429,
    );
  }

  const db = drizzle(c.env.DB);
  const now = new Date().toISOString();
  const secret = getAuthSecret(c.env, c.req.raw);
  const verified = await verifyOtpAttempt(db, secret, email, 'login', code, now);
  if (!verified.ok) {
    return c.json(apiError('INVALID_OTP', verified.message), 401);
  }

  let existingUser = await db.select().from(users).where(eq(users.email, email)).get();
  let isNewUser = false;
  const token = randomTokenHex(32);
  const tokenHash = await sha256Hex(token);
  const expiresAt = new Date(Date.now() + 30 * 86_400_000).toISOString();

  if (!existingUser) {
    isNewUser = true;
    const userId = crypto.randomUUID();
    const autoUsername = await generateUniqueUsername(db, email);
    await db.batch([
      db.insert(users).values({
        id: userId,
        email,
        username: autoUsername,
        usernameChangedAt: null,
        hasPassword: 0,
        displayName: '',
        weekStart: 1,
        timezone: 'Europe/Istanbul',
        createdAt: now,
        updatedAt: now,
      }),
      db.insert(userPrivacySettings).values({
        userId,
        profileVisibility: 'friends',
        allowFriendRequests: 'everyone',
        allowGroupInvites: 'everyone',
        blockedUserIdsJson: '[]',
        updatedAt: now,
      }),
      db.insert(notificationPreferences).values({
        userId,
        timezone: 'Europe/Istanbul',
        reminderTime: '20:00',
        quietStart: '22:00',
        quietEnd: '08:30',
        dailyEnabled: 1,
        socialEnabled: 1,
        updatedAt: now,
      }),
      db.insert(sessions).values({
        id: crypto.randomUUID(),
        userId,
        tokenHash,
        createdAt: now,
        expiresAt,
      }),
    ]);
    existingUser = await db.select().from(users).where(eq(users.id, userId)).get();
  } else {
    await db.insert(sessions).values({
      id: crypto.randomUUID(),
      userId: existingUser.id,
      tokenHash,
      createdAt: now,
      expiresAt,
    });
  }

  if (!existingUser) {
    return c.json(apiError('INTERNAL_ERROR', 'Kullanıcı oluşturulamadı.'), 500);
  }

  c.header('Set-Cookie', buildSessionCookie(c.req.raw, token));
  return c.json({
    isNewUser,
    user: toAuthUser(existingUser),
  });
});

authRoutes.post('/login', validateJson(loginSchema), async (c) => {
  const { email, password } = c.req.valid('json');
  const ip = clientIpKey(c);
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
      usernameChangedAt: users.usernameChangedAt,
      hasPassword: users.hasPassword,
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
  return c.json({ user: toAuthUser(row) });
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

authRoutes.post('/recover', validateJson(recoverPasswordSchema), async (c) => {
  const { email, recoveryCode, newPassword } = c.req.valid('json');
  const ip = clientIpKey(c);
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
      usernameChangedAt: users.usernameChangedAt,
      hasPassword: users.hasPassword,
      displayName: users.displayName,
      weekStart: users.weekStart,
      timezone: users.timezone,
      recoveryHash: credentials.recoveryHash,
    })
    .from(users)
    .innerJoin(credentials, eq(credentials.userId, users.id))
    .where(eq(users.email, email))
    .get();

  const secret = getAuthSecret(c.env, c.req.raw);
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
  const token = randomTokenHex(32);
  const tokenHash = await sha256Hex(token);
  const expiresAt = new Date(Date.now() + 30 * 86_400_000).toISOString();

  await db.batch([
    db.delete(sessions).where(eq(sessions.userId, row.id)),
    db
      .update(credentials)
      .set({ passwordHash, salt, iterations, recoveryHash: nextRecoveryHash, updatedAt: now })
      .where(eq(credentials.userId, row.id)),
    db.update(users).set({ hasPassword: 1, updatedAt: now }).where(eq(users.id, row.id)),
    db.insert(sessions).values({
      id: crypto.randomUUID(),
      userId: row.id,
      tokenHash,
      createdAt: now,
      expiresAt,
    }),
  ]);

  c.header('Set-Cookie', buildSessionCookie(c.req.raw, token));
  return c.json({
    user: toAuthUser({ ...row, hasPassword: 1 }),
    recoveryCode: nextRecoveryCode,
  });
});

const passwordConfirmSchema = z.object({
  password: z.string().min(1, 'Şifreni gir.'),
});

authRoutes.post('/recovery-code', requireAuth, validateJson(passwordConfirmSchema), async (c) => {
  const user = c.get('user');
  if (!user) return c.json(apiError('UNAUTHORIZED', 'Oturum bulunamadı.'), 401);
  const ip = clientIpKey(c);
  if (!(await checkRateLimit(c, `reccode:user:${user.id}:${ip}`, 10))) {
    return c.json(
      apiError('RATE_LIMITED', 'Çok fazla deneme yapıldı. 15 dakika sonra yeniden dene.'),
      429,
    );
  }

  const { password } = c.req.valid('json');
  const db = drizzle(c.env.DB);
  const cred = await db.select().from(credentials).where(eq(credentials.userId, user.id)).get();
  if (!cred) return c.json(apiError('NOT_FOUND', 'Kimlik bilgisi bulunamadı.'), 404);

  const hash = await derivePasswordHash(password, cred.salt, cred.iterations);
  if (!timingSafeEqualStr(hash, cred.passwordHash)) {
    return c.json(apiError('INVALID_CREDENTIALS', 'Şifren doğrulanamadı.'), 401);
  }

  const recoveryCode = generateRecoveryCode();
  const recoveryHash = await hashRecoveryCode(
    getAuthSecret(c.env, c.req.raw),
    user.email,
    recoveryCode,
  );
  await db
    .update(credentials)
    .set({ recoveryHash, updatedAt: new Date().toISOString() })
    .where(eq(credentials.userId, user.id));
  return c.json({ recoveryCode });
});

authRoutes.post('/password/set', requireAuth, validateJson(setPasswordSchema), async (c) => {
  const user = c.get('user');
  if (!user) return c.json(apiError('UNAUTHORIZED', 'Oturum bulunamadı.'), 401);
  const ip = clientIpKey(c);
  if (!(await checkRateLimit(c, `pwset:user:${user.id}:${ip}`, 10))) {
    return c.json(
      apiError('RATE_LIMITED', 'Çok fazla deneme yapıldı. 15 dakika sonra yeniden dene.'),
      429,
    );
  }

  const { currentPassword, newPassword, otpCode } = c.req.valid('json');
  const db = drizzle(c.env.DB);
  const cred = await db.select().from(credentials).where(eq(credentials.userId, user.id)).get();
  const now = new Date().toISOString();
  const salt = randomTokenHex(16);
  const passwordHash = await derivePasswordHash(newPassword, salt, 100_000);
  const currentToken = readSessionToken(c.req.raw);
  const currentTokenHash = currentToken ? await sha256Hex(currentToken) : null;

  if (cred) {
    if (otpCode) {
      const secret = getAuthSecret(c.env, c.req.raw);
      const verified = await verifyOtpAttempt(db, secret, user.email, 'login', otpCode, now);
      if (!verified.ok) {
        return c.json(apiError('INVALID_OTP', verified.message), 401);
      }
    } else if (currentPassword) {
      const curHash = await derivePasswordHash(currentPassword, cred.salt, cred.iterations);
      if (!timingSafeEqualStr(curHash, cred.passwordHash)) {
        return c.json(apiError('INVALID_CREDENTIALS', 'Mevcut şifren hatalı.'), 401);
      }
    } else {
      return c.json(
        apiError('INVALID_CREDENTIALS', 'Mevcut şifreni veya e-posta kodunu gir.'),
        400,
      );
    }
    const stmts = [
      db
        .update(credentials)
        .set({ passwordHash, salt, iterations: 100_000, updatedAt: now })
        .where(eq(credentials.userId, user.id)),
      db.update(users).set({ hasPassword: 1, updatedAt: now }).where(eq(users.id, user.id)),
      ...(currentTokenHash
        ? [
            db
              .delete(sessions)
              .where(and(eq(sessions.userId, user.id), ne(sessions.tokenHash, currentTokenHash))),
          ]
        : []),
    ];
    await db.batch(stmts as [(typeof stmts)[0], ...typeof stmts]);
  } else {
    const recoveryCode = generateRecoveryCode();
    const recoveryHash = await hashRecoveryCode(
      getAuthSecret(c.env, c.req.raw),
      user.email,
      recoveryCode,
    );
    const stmts = [
      db.insert(credentials).values({
        userId: user.id,
        passwordHash,
        salt,
        iterations: 100_000,
        recoveryHash,
        updatedAt: now,
      }),
      db.update(users).set({ hasPassword: 1, updatedAt: now }).where(eq(users.id, user.id)),
      ...(currentTokenHash
        ? [
            db
              .delete(sessions)
              .where(and(eq(sessions.userId, user.id), ne(sessions.tokenHash, currentTokenHash))),
          ]
        : []),
    ];
    await db.batch(stmts as [(typeof stmts)[0], ...typeof stmts]);
  }

  return c.json({ ok: true, hasPassword: true });
});

authRoutes.delete('/account', requireAuth, validateJson(deleteAccountSchema), async (c) => {
  const user = c.get('user');
  if (!user) return c.json(apiError('UNAUTHORIZED', 'Oturum bulunamadı.'), 401);
  const ip = clientIpKey(c);
  if (!(await checkRateLimit(c, `delacct:user:${user.id}:${ip}`, 8))) {
    return c.json(
      apiError('RATE_LIMITED', 'Çok fazla deneme yapıldı. 15 dakika sonra yeniden dene.'),
      429,
    );
  }

  const { password, otpCode } = c.req.valid('json');
  const db = drizzle(c.env.DB);

  // Prevent cascade-deleting multi-member groups owned by this user
  const ownedGroups = await db
    .select({ id: groups.id, name: groups.name })
    .from(groups)
    .where(eq(groups.ownerId, user.id));
  const blockingGroups: Array<{ id: string; name: string }> = [];
  for (const g of ownedGroups) {
    const members = await db
      .select({ id: groupMembers.id })
      .from(groupMembers)
      .where(eq(groupMembers.groupId, g.id));
    if (members.length > 1) {
      blockingGroups.push({ id: g.id, name: g.name });
    }
  }
  if (blockingGroups.length > 0) {
    return c.json(
      apiError(
        'TRANSFER_REQUIRED',
        'Hesabını silmeden önce sahibi olduğun grupların sahipliğini devret.',
        { groups: blockingGroups },
      ),
      409,
    );
  }

  if (password) {
    const cred = await db.select().from(credentials).where(eq(credentials.userId, user.id)).get();
    if (!cred) {
      return c.json(
        apiError('INVALID_CREDENTIALS', 'Bu hesapta şifre tanımlı değil. E-posta kodu kullan.'),
        400,
      );
    }
    const hash = await derivePasswordHash(password, cred.salt, cred.iterations);
    if (!timingSafeEqualStr(hash, cred.passwordHash)) {
      return c.json(apiError('INVALID_CREDENTIALS', 'Şifren doğrulanamadı.'), 401);
    }
  } else if (otpCode) {
    const now = new Date().toISOString();
    const secret = getAuthSecret(c.env, c.req.raw);
    const verified = await verifyOtpAttempt(db, secret, user.email, 'delete_account', otpCode, now);
    if (!verified.ok) {
      return c.json(apiError('INVALID_OTP', verified.message), 401);
    }
  }

  await db.delete(users).where(eq(users.id, user.id));
  c.header('Set-Cookie', buildClearSessionCookie(c.req.raw));
  return c.json({ ok: true });
});
