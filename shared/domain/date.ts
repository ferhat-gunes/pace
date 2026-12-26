export const WEEKDAYS_TR = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'] as const;
export const WEEKDAY_JS_VALUES = [1, 2, 3, 4, 5, 6, 0] as const;

const LONG_DATE_TR = new Intl.DateTimeFormat('tr-TR', {
  day: 'numeric',
  month: 'long',
  weekday: 'long',
});

const SHORT_DAY_TR = new Intl.DateTimeFormat('tr-TR', { weekday: 'short' });

const SHORT_DATE_TR = new Intl.DateTimeFormat('tr-TR', {
  day: 'numeric',
  month: 'short',
});

const NUMBER_TR = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 2 });

export function localDateIso(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function localDateIsoForTz(timezone = 'Europe/Istanbul', date: Date = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone || 'Europe/Istanbul',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date);
    const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
    if (map.year && map.month && map.day) {
      return `${map.year}-${map.month}-${map.day}`;
    }
  } catch {
    // Fallback to UTC ISO date on invalid IANA timezone
  }
  return date.toISOString().slice(0, 10);
}

export function parseDateKey(key: string): Date {
  const parts = key.split('-').map(Number);
  const y = parts[0] ?? 2026;
  const m = parts[1] ?? 1;
  const d = parts[2] ?? 1;
  return new Date(y, m - 1, d, 12, 0, 0, 0);
}

export function addDays(key: string, amount: number): string {
  const date = parseDateKey(key);
  date.setDate(date.getDate() + amount);
  return localDateIso(date);
}

export function diffDays(fromKey: string, toKey: string): number {
  const msPerDay = 86_400_000;
  const a = parseDateKey(fromKey).getTime();
  const b = parseDateKey(toKey).getTime();
  return Math.round((b - a) / msPerDay);
}

export function weekStartIso(key: string, firstDay: 0 | 1 = 1): string {
  const date = parseDateKey(key);
  const offset = (date.getDay() - firstDay + 7) % 7;
  date.setDate(date.getDate() - offset);
  return localDateIso(date);
}

export function weekDaysIso(key: string, firstDay: 0 | 1 = 1): string[] {
  const start = weekStartIso(key, firstDay);
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

export function formatLongDateTr(key: string): string {
  return LONG_DATE_TR.format(parseDateKey(key));
}

export function formatShortDayTr(key: string): string {
  return SHORT_DAY_TR.format(parseDateKey(key));
}

export function formatDayNumberTr(key: string): string {
  return String(parseDateKey(key).getDate());
}

export function formatShortDateTr(key: string): string {
  return SHORT_DATE_TR.format(parseDateKey(key));
}

export function formatNumberTr(value: number): string {
  return NUMBER_TR.format(value);
}
