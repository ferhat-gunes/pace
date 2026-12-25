import type { D1Database, ExecutionContext, ScheduledEvent } from '@cloudflare/workers-types';
import { type WebPushEnv, sendWebPush } from '../functions/lib/webpush';

interface PushEnv extends WebPushEnv {
  DB: D1Database;
}

interface DueRow {
  user_id: string;
  timezone: string;
  reminder_time: string;
  quiet_start: string;
  quiet_end: string;
  last_sent_date: string | null;
  sub_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}

function localClockForTz(tz: string) {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz || 'Europe/Istanbul',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(new Date());
    const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
    return {
      date: `${map.year}-${map.month}-${map.day}`,
      hhmm: `${map.hour === '24' ? '00' : map.hour}:${map.minute}`,
    };
  } catch {
    const now = new Date();
    return {
      date: now.toISOString().slice(0, 10),
      hhmm: now.toISOString().slice(11, 16),
    };
  }
}

function isWithinQuietHours(hhmm: string, quietStart: string, quietEnd: string) {
  if (!quietStart || !quietEnd || quietStart === quietEnd) return false;
  if (quietStart < quietEnd) {
    return hhmm >= quietStart && hhmm < quietEnd;
  }
  return hhmm >= quietStart || hhmm < quietEnd;
}

async function dispatchDueDailyPushes(env: PushEnv) {
  if (!env?.DB) return { sent: 0 };

  const { results } = await env.DB.prepare(
    `SELECT
       np.user_id,
       np.timezone,
       np.reminder_time,
       np.quiet_start,
       np.quiet_end,
       np.last_sent_date,
       ps.id AS sub_id,
       ps.endpoint,
       ps.p256dh,
       ps.auth
     FROM notification_preferences np
     JOIN push_subscriptions ps ON ps.user_id = np.user_id
     WHERE np.daily_enabled = 1`,
  ).all<DueRow>();

  let sent = 0;
  for (const row of results ?? []) {
    const clock = localClockForTz(row.timezone);
    if (row.last_sent_date === clock.date) continue;
    if (clock.hhmm < (row.reminder_time || '20:00')) continue;
    if (isWithinQuietHours(clock.hhmm, row.quiet_start, row.quiet_end)) continue;

    const result = await sendWebPush(
      { endpoint: row.endpoint, p256dh: row.p256dh, auth: row.auth },
      {
        title: 'PACE — Günlük Hatırlatma',
        body: 'Bugünkü alışkanlıklarını tamamlamak için sakin bir an.',
        url: '/',
        tag: `daily-${clock.date}`,
      },
      env,
    );

    if (result.expired) {
      await env.DB.prepare('DELETE FROM push_subscriptions WHERE id = ?').bind(row.sub_id).run();
    } else if (result.sent) {
      sent++;
      await env.DB.prepare(
        'UPDATE notification_preferences SET last_sent_date = ? WHERE user_id = ?',
      )
        .bind(clock.date, row.user_id)
        .run();
    }
  }

  return { sent };
}

export default {
  async scheduled(_event: ScheduledEvent, env: PushEnv, ctx: ExecutionContext) {
    ctx.waitUntil(dispatchDueDailyPushes(env));
  },
  async fetch(request: Request, env: PushEnv) {
    if (new URL(request.url).pathname === '/health') {
      return new Response(JSON.stringify({ ok: true, hasDb: Boolean(env.DB) }), {
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return new Response('PACE Push Dispatcher', { status: 200 });
  },
};
