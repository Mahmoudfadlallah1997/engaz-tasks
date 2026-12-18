import type { DateKey } from './types.ts';

// كل التواريخ في التطبيق عبارة عن نص YYYY-MM-DD بتوقيت القاهرة.
// العمليات الحسابية على الأيام بتتم بالتقويم (UTC) عشان نتجنب مشاكل التوقيت الصيفي.

export const TZ = 'Africa/Cairo'; // الاسم الصحيح في قاعدة IANA (Asia/Cairo غير موجود)

const MONTHS_AR = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const DAYS_AR = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

const keyFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: TZ,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const timeFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: TZ,
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** تاريخ اليوم بتوقيت القاهرة */
export function todayKey(now: Date = new Date()): DateKey {
  return keyFormatter.format(now);
}

/** الساعة والدقيقة الآن بتوقيت القاهرة بصيغة HH:MM */
export function cairoTime(now: Date = new Date()): string {
  return timeFormatter.format(now);
}

export function isValidKey(k: unknown): k is DateKey {
  if (typeof k !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(k)) return false;
  const [y, m, d] = k.split('-').map(Number);
  if (m < 1 || m > 12 || d < 1) return false;
  return d <= daysInMonth(y, m);
}

export function parseKey(k: DateKey): { y: number; m: number; d: number } {
  const [y, m, d] = k.split('-').map(Number);
  return { y, m, d };
}

export function toKey(y: number, m: number, d: number): DateKey {
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

function utc(k: DateKey): number {
  const { y, m, d } = parseKey(k);
  return Date.UTC(y, m - 1, d);
}

export function addDays(k: DateKey, n: number): DateKey {
  const dt = new Date(utc(k) + n * 86400000);
  return toKey(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

/** عدد الأيام من a إلى b (موجب لو b بعد a) */
export function diffDays(a: DateKey, b: DateKey): number {
  return Math.round((utc(b) - utc(a)) / 86400000);
}

/** 0=الأحد ... 6=السبت */
export function weekday(k: DateKey): number {
  return new Date(utc(k)).getUTCDay();
}

export function daysInMonth(y: number, m: number): number {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

export function startOfWeek(k: DateKey, weekStart: number): DateKey {
  const back = (weekday(k) - weekStart + 7) % 7;
  return addDays(k, -back);
}

export function eachDay(from: DateKey, to: DateKey): DateKey[] {
  const out: DateKey[] = [];
  for (let k = from; k <= to; k = addDays(k, 1)) out.push(k);
  return out;
}

export function monthRange(y: number, m: number): { from: DateKey; to: DateKey } {
  return { from: toKey(y, m, 1), to: toKey(y, m, daysInMonth(y, m)) };
}

export function addMonths(y: number, m: number, n: number): { y: number; m: number } {
  const idx = y * 12 + (m - 1) + n;
  return { y: Math.floor(idx / 12), m: (idx % 12) + 1 };
}

export function maxKey(a: DateKey, b: DateKey): DateKey {
  return a > b ? a : b;
}
export function minKey(a: DateKey, b: DateKey): DateKey {
  return a < b ? a : b;
}

// ----- عرض عربي -----

const nf = new Intl.NumberFormat('ar-EG');
/** رقم بالأرقام العربية */
export function n(num: number): string {
  return nf.format(num);
}

export function monthNameAr(m: number): string {
  return MONTHS_AR[m - 1];
}

export function dayNameAr(k: DateKey): string {
  return DAYS_AR[weekday(k)];
}

export function formatLong(k: DateKey): string {
  const { y, m, d } = parseKey(k);
  return `${dayNameAr(k)} ${n(d)} ${MONTHS_AR[m - 1]} ${n(y).replace(/٬/g, '')}`;
}

export function formatShort(k: DateKey): string {
  const { m, d } = parseKey(k);
  return `${n(d)} ${MONTHS_AR[m - 1]}`;
}

export function greeting(hhmm: string): string {
  const h = Number(hhmm.slice(0, 2));
  if (h >= 4 && h < 12) return 'صباح الخير';
  if (h >= 12 && h < 17) return 'نهارك سعيد';
  if (h >= 17 && h < 21) return 'مساء الخير';
  return 'مساء النور';
}

/** اللحظة الفعلية (Date) لتاريخ + ساعة HH:MM بتوقيت القاهرة (بتراعي الصيفي) */
export function cairoInstant(key: DateKey, hhmm: string): Date {
  const { y, m, d } = parseKey(key);
  const [h, mi] = hhmm.split(':').map(Number);
  for (const offset of [2, 3]) {
    const guess = new Date(Date.UTC(y, m - 1, d, h - offset, mi));
    if (todayKey(guess) === key && cairoTime(guess) === `${String(h).padStart(2, '0')}:${String(mi).padStart(2, '0')}`) return guess;
  }
  return new Date(Date.UTC(y, m - 1, d, h - 2, mi));
}
