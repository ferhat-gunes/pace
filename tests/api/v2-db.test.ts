import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { app } from '../../functions/api/v1/[[route]]';

function createSqliteD1(): D1Database {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec('PRAGMA foreign_keys = ON;');

  const migrations = [
    'migrations/0001_initial.sql',
    'migrations/0002_v2_auth_progressive_groups.sql',
    'migrations/0003_relax_habit_target_check.sql',
  ];
  for (const file of migrations) {
    const sql = readFileSync(resolve(process.cwd(), file), 'utf8');
    sqlite.exec(sql);
  }

  const normalizeParam = (v: unknown) => {
    if (v === undefined) return null;
    if (typeof v === 'boolean') return v ? 1 : 0;
    return v as string | number | bigint | Uint8Array | null;
  };

  class Prepared {
    constructor(
      private readonly sql: string,
      private readonly params: unknown[] = [],
    ) {}

    bind(...params: unknown[]) {
      return new Prepared(
        this.sql,
        params.map((p) => normalizeParam(p)),
      );
    }

    private execAll() {
      const stmt = sqlite.prepare(this.sql);
      return stmt.all(...(this.params as never[])) as Record<string, unknown>[];
    }

    async all<T = Record<string, unknown>>() {
      return {
        success: true as const,
        results: this.execAll() as T[],
        meta: {
          duration: 0,
          size_after: 0,
          rows_read: 0,
          rows_written: 0,
          last_row_id: 0,
          changed_db: false,
          changes: 0,
        },
      };
    }

    async first<T = unknown>(colName?: string): Promise<T | null> {
      const rows = this.execAll();
      const row = rows[0];
      if (!row) return null;
      if (colName) return (row[colName] as T) ?? null;
      return row as T;
    }

    async raw<T = unknown[]>(options?: { columnNames?: boolean }): Promise<T[]> {
      const stmt = sqlite.prepare(this.sql);
      const rows = stmt.all(...(this.params as never[])) as Record<string, unknown>[];
      const values = rows.map((r) => Object.values(r));
      if (options?.columnNames && rows[0]) {
        return [Object.keys(rows[0]), ...values] as T[];
      }
      return values as T[];
    }

    async run() {
      const stmt = sqlite.prepare(this.sql);
      const info = stmt.run(...(this.params as never[]));
      return {
        success: true as const,
        results: [],
        meta: {
          duration: 0,
          size_after: 0,
          rows_read: 0,
          rows_written: Number(info.changes ?? 0),
          last_row_id: Number(info.lastInsertRowid ?? 0),
          changed_db: Number(info.changes ?? 0) > 0,
          changes: Number(info.changes ?? 0),
        },
      };
    }
  }

  return {
    prepare(query: string) {
      return new Prepared(query) as unknown as D1PreparedStatement;
    },
    async dump() {
      return new ArrayBuffer(0);
    },
    async batch<T = unknown>(statements: D1PreparedStatement[]) {
      sqlite.exec('BEGIN IMMEDIATE;');
      try {
        const results: D1Result<T>[] = [];
        for (const s of statements) {
          const prep = s as unknown as Prepared;
          const isSelect = /^\s*(SELECT|PRAGMA|WITH)\b/i.test(
            (prep as unknown as { sql: string }).sql,
          );
          results.push(
            (isSelect ? await prep.all<T>() : await prep.run()) as unknown as D1Result<T>,
          );
        }
        sqlite.exec('COMMIT;');
        return results;
      } catch (err) {
        sqlite.exec('ROLLBACK;');
        throw err;
      }
    },
    async exec(query: string) {
      sqlite.exec(query);
      return { count: 1, duration: 0 };
    },
    withSession() {
      return this as unknown as D1DatabaseSession;
    },
  } as unknown as D1Database;
}

function makeEnv(db: D1Database, extra: Record<string, unknown> = {}) {
  return {
    DB: db,
    AUTH_SECRET: 'test-auth-secret-32-chars-minimum-ok',
    ALLOW_DEV_OTP: '1',
    ...extra,
  };
}

function extractSessionCookie(res: Response): string {
  const setCookie = res.headers.get('set-cookie') ?? '';
  const match = setCookie.match(/pace_session=([^;]+)/);
  if (!match) throw new Error('Missing pace_session cookie');
  return `pace_session=${match[1]}`;
}

async function signUpViaOtp(
  db: D1Database,
  email: string,
  envExtra: Record<string, unknown> = {},
): Promise<{ cookie: string; userId: string; username: string | null }> {
  const env = makeEnv(db, envExtra);
  const reqRes = await app.request(
    'http://localhost/api/v1/auth/otp/request',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'http://localhost' },
      body: JSON.stringify({ email, purpose: 'login' }),
    },
    env,
  );
  expect(reqRes.status).toBe(200);
  const { devCode } = (await reqRes.json()) as { devCode?: string };
  expect(devCode).toMatch(/^\d{6}$/);

  const verRes = await app.request(
    'http://localhost/api/v1/auth/otp/verify',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'http://localhost' },
      body: JSON.stringify({ email, code: devCode, purpose: 'login' }),
    },
    env,
  );
  expect(verRes.status).toBe(200);
  const cookie = extractSessionCookie(verRes);
  const data = (await verRes.json()) as { user: { id: string; username: string | null } };
  return { cookie, userId: data.user.id, username: data.user.username };
}

describe('API v2 with SQLite-backed D1 migrations', () => {
  it('blocks devCode OTP outside localhost or when ALLOW_DEV_OTP is disabled', async () => {
    const db = createSqliteD1();

    const prodRes = await app.request(
      'https://pace.ferhatgunes.com.tr/api/v1/auth/otp/request',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://pace.ferhatgunes.com.tr',
        },
        body: JSON.stringify({ email: 'prod@example.com', purpose: 'login' }),
      },
      makeEnv(db, { ALLOW_DEV_OTP: '1' }),
    );
    expect(prodRes.status).toBe(503);
    const prodBody = (await prodRes.json()) as { devCode?: string; error: { code: string } };
    expect(prodBody.devCode).toBeUndefined();
    expect(prodBody.error.code).toBe('EMAIL_UNAVAILABLE');

    const localDisabled = await app.request(
      'http://localhost/api/v1/auth/otp/request',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: 'http://localhost' },
        body: JSON.stringify({ email: 'local@example.com', purpose: 'login' }),
      },
      makeEnv(db, { ALLOW_DEV_OTP: '0' }),
    );
    expect(localDisabled.status).toBe(503);
  });

  it('assigns username on OTP signup and locks it after 1 change', async () => {
    const db = createSqliteD1();
    const env = makeEnv(db);
    const { cookie, username } = await signUpViaOtp(db, 'ali@example.com');
    expect(username).toBeTruthy();

    const firstChange = await app.request(
      'http://localhost/api/v1/profile',
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'http://localhost',
          Cookie: cookie,
        },
        body: JSON.stringify({ username: 'ali_pace' }),
      },
      env,
    );
    expect(firstChange.status).toBe(200);
    const firstBody = (await firstChange.json()) as {
      user: { username: string; usernameChangedAt: string };
    };
    expect(firstBody.user.username).toBe('ali_pace');
    expect(firstBody.user.usernameChangedAt).toBeTruthy();

    const secondChange = await app.request(
      'http://localhost/api/v1/profile',
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'http://localhost',
          Cookie: cookie,
        },
        body: JSON.stringify({ username: 'ali_ikinci' }),
      },
      env,
    );
    expect(secondChange.status).toBe(409);
    const secondBody = (await secondChange.json()) as { error: { code: string } };
    expect(secondBody.error.code).toBe('USERNAME_LOCKED');
  });

  it('supports at_most target=0 (migration 0003) and enforces optimistic checkin revision', async () => {
    const db = createSqliteD1();
    const env = makeEnv(db);
    const { cookie } = await signUpViaOtp(db, 'sigara@example.com');

    const createRes = await app.request(
      'http://localhost/api/v1/habits',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'http://localhost',
          Cookie: cookie,
        },
        body: JSON.stringify({
          name: 'Sigara Azaltma',
          tracking: 'quantity',
          direction: 'at_most',
          unit: 'adet',
          target: 0,
          schedule: { type: 'daily' },
        }),
      },
      env,
    );
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as { habit: { id: string; target: number } };
    expect(created.habit.target).toBe(0);

    const firstPut = await app.request(
      `http://localhost/api/v1/habits/${created.habit.id}/check-ins/2026-04-01`,
      {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'http://localhost',
          Cookie: cookie,
        },
        body: JSON.stringify({ value: 0, idempotencyKey: 'idem-key-01' }),
      },
      env,
    );
    expect(firstPut.status).toBe(200);

    const stalePut = await app.request(
      `http://localhost/api/v1/habits/${created.habit.id}/check-ins/2026-04-01`,
      {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'http://localhost',
          Cookie: cookie,
        },
        body: JSON.stringify({ value: 1, expectedRevision: 0, idempotencyKey: 'idem-key-02' }),
      },
      env,
    );
    expect(stalePut.status).toBe(409);
    const conflict = (await stalePut.json()) as { error: { code: string } };
    expect(conflict.error.code).toBe('CONFLICT_REVISION');
  });

  it('rejects non-member reaction IDOR and deduplicates group habits across members', async () => {
    const db = createSqliteD1();
    const env = makeEnv(db);
    const owner = await signUpViaOtp(db, 'owner@example.com');
    const member = await signUpViaOtp(db, 'member@example.com');
    const outsider = await signUpViaOtp(db, 'outsider@example.com');

    const groupRes = await app.request(
      'http://localhost/api/v1/groups',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'http://localhost',
          Cookie: owner.cookie,
        },
        body: JSON.stringify({ name: 'Sabah Koşusu', description: '' }),
      },
      env,
    );
    expect(groupRes.status).toBe(201);
    const { id: groupId } = (await groupRes.json()) as { id: string };

    const inviteRes = await app.request(
      'http://localhost/api/v1/invites',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'http://localhost',
          Cookie: owner.cookie,
        },
        body: JSON.stringify({ type: 'group', groupId }),
      },
      env,
    );
    const { token } = (await inviteRes.json()) as { token: string };

    const habitRes = await app.request(
      'http://localhost/api/v1/habits',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'http://localhost',
          Cookie: owner.cookie,
        },
        body: JSON.stringify({
          name: 'Koşu',
          tracking: 'check',
          direction: 'at_least',
          unit: '',
          target: 1,
          schedule: { type: 'daily' },
          groupId,
        }),
      },
      env,
    );
    expect(habitRes.status).toBe(201);

    const joinRes = await app.request(
      `http://localhost/api/v1/invites/${token}/respond`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'http://localhost',
          Cookie: member.cookie,
        },
        body: JSON.stringify({ action: 'accept' }),
      },
      env,
    );
    expect(joinRes.status).toBe(200);

    const detailRes = await app.request(
      `http://localhost/api/v1/groups/${groupId}`,
      { headers: { Cookie: owner.cookie } },
      env,
    );
    expect(detailRes.status).toBe(200);
    const detail = (await detailRes.json()) as { habits: Array<{ id: string }> };
    expect(detail.habits).toHaveLength(1);

    const outsiderIdorRes = await app.request(
      `http://localhost/api/v1/groups/${groupId}/reactions`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'http://localhost',
          Cookie: outsider.cookie,
        },
        body: JSON.stringify({
          targetUserId: owner.userId,
          habitDate: '2026-04-01',
          reactionType: 'cheer',
          message: '',
        }),
      },
      env,
    );
    expect(outsiderIdorRes.status).toBe(403);

    const nonMemberTargetRes = await app.request(
      `http://localhost/api/v1/groups/${groupId}/reactions`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'http://localhost',
          Cookie: owner.cookie,
        },
        body: JSON.stringify({
          targetUserId: outsider.userId,
          habitDate: '2026-04-01',
          reactionType: 'cheer',
          message: '',
        }),
      },
      env,
    );
    expect(nonMemberTargetRes.status).toBe(404);
  });

  it('isolates backup import from overwriting another user habits', async () => {
    const db = createSqliteD1();
    const env = makeEnv(db);
    const victim = await signUpViaOtp(db, 'victim@example.com');
    const attacker = await signUpViaOtp(db, 'attacker@example.com');

    const vHabitRes = await app.request(
      'http://localhost/api/v1/habits',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'http://localhost',
          Cookie: victim.cookie,
        },
        body: JSON.stringify({
          name: 'Gizli Alışkanlık',
          tracking: 'check',
          direction: 'at_least',
          unit: '',
          target: 1,
          schedule: { type: 'daily' },
        }),
      },
      env,
    );
    const { habit: vHabit } = (await vHabitRes.json()) as { habit: { id: string } };

    const importRes = await app.request(
      'http://localhost/api/v1/backup/import',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'http://localhost',
          Cookie: attacker.cookie,
        },
        body: JSON.stringify({
          version: 2,
          exportedAt: new Date().toISOString(),
          preferences: { weekStart: 1 },
          habits: [
            {
              id: vHabit.id,
              userId: attacker.userId,
              name: 'Saldırgan Kopyası',
              tracking: 'check',
              direction: 'at_least',
              unit: '',
              target: 1,
              schedule: { type: 'daily' },
              reminderTime: null,
              startDate: '2026-04-01',
              paused: false,
              archivedAt: null,
              versions: [],
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            },
          ],
          checkins: [
            {
              id: crypto.randomUUID(),
              userId: attacker.userId,
              habitId: vHabit.id,
              habitDate: '2026-04-01',
              value: 1,
              note: '',
              idempotencyKey: 'imp-test-1',
              deleted: false,
              revision: 1,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            },
          ],
        }),
      },
      env,
    );
    expect(importRes.status).toBe(200);

    const victimHabitsRes = await app.request(
      'http://localhost/api/v1/habits',
      { headers: { Cookie: victim.cookie } },
      env,
    );
    const victimHabits = (await victimHabitsRes.json()) as {
      habits: Array<{ id: string; name: string }>;
      checkins: Array<{ habitId: string }>;
    };
    expect(victimHabits.habits[0]?.name).toBe('Gizli Alışkanlık');
    expect(victimHabits.checkins).toHaveLength(0);
  });

  it('preserves child habit_versions and checkins when 0003 runs inside a FK-enabled transaction', () => {
    const sqlite = new DatabaseSync(':memory:');
    sqlite.exec('PRAGMA foreign_keys = ON;');
    sqlite.exec(readFileSync(resolve(process.cwd(), 'migrations/0001_initial.sql'), 'utf8'));
    sqlite.exec(
      readFileSync(
        resolve(process.cwd(), 'migrations/0002_v2_auth_progressive_groups.sql'),
        'utf8',
      ),
    );

    const now = new Date().toISOString();
    sqlite
      .prepare('INSERT INTO users (id, email, created_at, updated_at) VALUES (?, ?, ?, ?)')
      .run('u1', 'keep@example.com', now, now);
    sqlite
      .prepare(
        `INSERT INTO habits (id, user_id, name, tracking, direction, unit, target, schedule_type, schedule_days, start_date, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        'h1',
        'u1',
        'Su İç',
        'quantity',
        'at_least',
        'ml',
        2000,
        'daily',
        '[]',
        '2026-04-01',
        now,
        now,
      );
    sqlite
      .prepare(
        `INSERT INTO habit_versions (id, habit_id, user_id, effective_from, settings_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .run('hv1', 'h1', 'u1', '2026-04-01', '{}', now);
    sqlite
      .prepare(
        `INSERT INTO checkins (id, user_id, habit_id, habit_date, value, revision, note, idempotency_key, deleted, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run('ck1', 'u1', 'h1', '2026-04-01', 2000, 1, '', 'idem-1', 0, now, now);

    sqlite.exec('BEGIN;');
    sqlite.exec(
      readFileSync(resolve(process.cwd(), 'migrations/0003_relax_habit_target_check.sql'), 'utf8'),
    );
    sqlite.exec('COMMIT;');

    const hCount = sqlite.prepare('SELECT COUNT(*) AS c FROM habits').all()[0] as { c: number };
    const hvCount = sqlite.prepare('SELECT COUNT(*) AS c FROM habit_versions').all()[0] as {
      c: number;
    };
    const ckCount = sqlite.prepare('SELECT COUNT(*) AS c FROM checkins').all()[0] as { c: number };
    expect(hCount.c).toBe(1);
    expect(hvCount.c).toBe(1);
    expect(ckCount.c).toBe(1);

    sqlite
      .prepare(
        `INSERT INTO habits (id, user_id, name, tracking, direction, unit, target, schedule_type, schedule_days, start_date, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        'h2',
        'u1',
        'Sigara',
        'quantity',
        'at_most',
        'adet',
        0,
        'daily',
        '[]',
        '2026-04-01',
        now,
        now,
      );
    const h2Count = sqlite.prepare('SELECT COUNT(*) AS c FROM habits').all()[0] as { c: number };
    expect(h2Count.c).toBe(2);
  });

  it('returns blockedUsers with username, enforces allowGroupInvites=friends, and syncs timezone', async () => {
    const db = createSqliteD1();
    const env = makeEnv(db);
    const alice = await signUpViaOtp(db, 'alice@example.com');
    const bob = await signUpViaOtp(db, 'bob@example.com');

    // Alice blocks Bob -> GET /privacy returns blockedUsers with @username
    const blockRes = await app.request(
      `http://localhost/api/v1/privacy/block/${bob.userId}`,
      { method: 'POST', headers: { Origin: 'http://localhost', Cookie: alice.cookie } },
      env,
    );
    expect(blockRes.status).toBe(200);

    const privRes = await app.request(
      'http://localhost/api/v1/privacy',
      { headers: { Cookie: alice.cookie } },
      env,
    );
    expect(privRes.status).toBe(200);
    const priv = (await privRes.json()) as {
      blockedUsers: Array<{ id: string; username: string | null }>;
    };
    expect(priv.blockedUsers).toHaveLength(1);
    expect(priv.blockedUsers[0]?.id).toBe(bob.userId);
    expect(priv.blockedUsers[0]?.username).toBe(bob.username);

    // Unblock and set allowGroupInvites = 'friends' for Bob
    await app.request(
      `http://localhost/api/v1/privacy/block/${bob.userId}`,
      { method: 'DELETE', headers: { Origin: 'http://localhost', Cookie: alice.cookie } },
      env,
    );
    await app.request(
      'http://localhost/api/v1/privacy',
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'http://localhost',
          Cookie: bob.cookie,
        },
        body: JSON.stringify({
          profileVisibility: 'friends',
          allowFriendRequests: 'everyone',
          allowGroupInvites: 'friends',
        }),
      },
      env,
    );

    const gRes = await app.request(
      'http://localhost/api/v1/groups',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'http://localhost',
          Cookie: alice.cookie,
        },
        body: JSON.stringify({ name: 'Arkadaş Grubu', description: '' }),
      },
      env,
    );
    const { id: groupId } = (await gRes.json()) as { id: string };
    const invRes = await app.request(
      'http://localhost/api/v1/invites',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'http://localhost',
          Cookie: alice.cookie,
        },
        body: JSON.stringify({ type: 'group', groupId }),
      },
      env,
    );
    const { token } = (await invRes.json()) as { token: string };

    // Bob is NOT Alice's friend yet -> 403
    const nonFriendJoin = await app.request(
      `http://localhost/api/v1/invites/${token}/respond`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'http://localhost',
          Cookie: bob.cookie,
        },
        body: JSON.stringify({ action: 'accept' }),
      },
      env,
    );
    expect(nonFriendJoin.status).toBe(403);

    // PATCH /profile timezone syncs to notification_preferences
    await app.request(
      'http://localhost/api/v1/profile',
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'http://localhost',
          Cookie: alice.cookie,
        },
        body: JSON.stringify({ timezone: 'Europe/London' }),
      },
      env,
    );
    const prefRes = await app.request(
      'http://localhost/api/v1/notifications/preferences',
      { headers: { Cookie: alice.cookie } },
      env,
    );
    const prefBody = (await prefRes.json()) as { preferences: { timezone: string } };
    expect(prefBody.preferences.timezone).toBe('Europe/London');
  });

  it('allows resetting existing password via OTP, returns blocking groups on 409 DELETE, and deduplicates backup re-import', async () => {
    const db = createSqliteD1();
    const env = makeEnv(db);
    const owner = await signUpViaOtp(db, 'pw@example.com');
    const member = await signUpViaOtp(db, 'pw2@example.com');

    // Set initial password
    const set1 = await app.request(
      'http://localhost/api/v1/auth/password/set',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'http://localhost',
          Cookie: owner.cookie,
        },
        body: JSON.stringify({ newPassword: 'password123' }),
      },
      env,
    );
    expect(set1.status).toBe(200);

    // Reset password via OTP without knowing currentPassword
    const otpReq = await app.request(
      'http://localhost/api/v1/auth/otp/request',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: 'http://localhost' },
        body: JSON.stringify({ email: 'pw@example.com', purpose: 'login' }),
      },
      env,
    );
    const { devCode } = (await otpReq.json()) as { devCode: string };
    const set2 = await app.request(
      'http://localhost/api/v1/auth/password/set',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'http://localhost',
          Cookie: owner.cookie,
        },
        body: JSON.stringify({ newPassword: 'newpassword456', otpCode: devCode }),
      },
      env,
    );
    expect(set2.status).toBe(200);

    // Create multi-member group and verify DELETE /account returns 409 with details.groups
    const gRes = await app.request(
      'http://localhost/api/v1/groups',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'http://localhost',
          Cookie: owner.cookie,
        },
        body: JSON.stringify({ name: 'Devir Grubu', description: '' }),
      },
      env,
    );
    const { id: groupId } = (await gRes.json()) as { id: string };
    const invRes = await app.request(
      'http://localhost/api/v1/invites',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'http://localhost',
          Cookie: owner.cookie,
        },
        body: JSON.stringify({ type: 'group', groupId }),
      },
      env,
    );
    const { token } = (await invRes.json()) as { token: string };
    await app.request(
      `http://localhost/api/v1/invites/${token}/respond`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'http://localhost',
          Cookie: member.cookie,
        },
        body: JSON.stringify({ action: 'accept' }),
      },
      env,
    );

    const delRes = await app.request(
      'http://localhost/api/v1/auth/account',
      {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'http://localhost',
          Cookie: owner.cookie,
        },
        body: JSON.stringify({ password: 'newpassword456' }),
      },
      env,
    );
    expect(delRes.status).toBe(409);
    const delBody = (await delRes.json()) as {
      error: { code: string; details?: { groups?: Array<{ id: string; name: string }> } };
    };
    expect(delBody.error.code).toBe('TRANSFER_REQUIRED');
    expect(delBody.error.details?.groups?.[0]?.name).toBe('Devir Grubu');

    // Re-importing the same guest backup twice does not duplicate habits and saves weekStart=0
    const backupPayload = {
      version: 2,
      exportedAt: new Date().toISOString(),
      preferences: { weekStart: 0 },
      habits: [
        {
          id: 'guest-h-1',
          userId: 'guest-local',
          name: 'Kitap',
          tracking: 'check',
          direction: 'at_least',
          unit: '',
          target: 1,
          schedule: { type: 'daily' },
          reminderTime: null,
          startDate: '2026-04-01',
          paused: false,
          archivedAt: null,
          versions: [],
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      ],
      checkins: [],
    };
    const imp1 = await app.request(
      'http://localhost/api/v1/backup/import',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'http://localhost',
          Cookie: owner.cookie,
        },
        body: JSON.stringify({
          ...backupPayload,
          habits: [{ ...backupPayload.habits[0], id: 'g1' }],
        }),
      },
      env,
    );
    expect(((await imp1.json()) as { importedHabits: number }).importedHabits).toBe(1);

    const imp2 = await app.request(
      'http://localhost/api/v1/backup/import',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'http://localhost',
          Cookie: owner.cookie,
        },
        body: JSON.stringify({
          ...backupPayload,
          habits: [{ ...backupPayload.habits[0], id: 'g2' }],
        }),
      },
      env,
    );
    expect(((await imp2.json()) as { importedHabits: number }).importedHabits).toBe(0);

    const meRes = await app.request(
      'http://localhost/api/v1/auth/me',
      { headers: { Cookie: owner.cookie } },
      env,
    );
    expect(((await meRes.json()) as { user: { weekStart: number } }).user.weekStart).toBe(0);
  });
});
