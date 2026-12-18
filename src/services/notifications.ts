import { LocalNotifications } from '@capacitor/local-notifications';
import { addDays, cairoInstant, cairoTime } from '../domain/dates.ts';
import { dayStats } from '../domain/stats.ts';
import type { AppService } from './appService.ts';
import { isNative } from './native.ts';

const BASE_ID = 4100;
const DAYS = 14;
const TITLE = 'إنجاز';
const BODY = 'لسه عندك مهام ماكتملتش النهارده. افتح إنجاز وراجعها قبل ما اليوم يخلص.';

/** طلب إذن الإشعارات. بيرجّع true لو متاح. */
export async function requestPermission(): Promise<boolean> {
  if (isNative()) {
    const cur = await LocalNotifications.checkPermissions();
    if (cur.display === 'granted') return true;
    const r = await LocalNotifications.requestPermissions();
    return r.display === 'granted';
  }
  if (typeof Notification === 'undefined') return false;
  if (Notification.permission === 'granted') return true;
  return (await Notification.requestPermission()) === 'granted';
}

export function notificationsSupported(): boolean {
  return isNative() || typeof Notification !== 'undefined';
}

/**
 * Android: بنجدول إشعار لكل يوم من الـ 14 يوم الجايين (مش تكرار مفتوح)، وبنتخطى النهارده لو كل مهامه اكتملت.
 * كل ما التطبيق يتفتح أو يتغير بنعيد الجدولة. لو ما اتفتحش أكتر من 14 يوم الإشعارات هتقف.
 */
export async function rescheduleNative(svc: AppService): Promise<void> {
  const ids = Array.from({ length: DAYS }, (_, i) => ({ id: BASE_ID + i }));
  try {
    await LocalNotifications.cancel({ notifications: ids });
  } catch {
    /* مفيش إشعارات سابقة */
  }
  const s = svc.getSettings();
  if (!s.reminderEnabled) return;
  if (!(await requestPermission())) return;

  const today = svc.today();
  const todayStatsNow = dayStats(svc.executionsOn(today));
  const now = Date.now();
  const notifications = [];
  for (let i = 0; i < DAYS; i++) {
    const key = addDays(today, i);
    const at = cairoInstant(key, s.reminderTime);
    if (at.getTime() <= now + 5000) continue;
    if (i === 0 && todayStatsNow.pending === 0) continue; // مفيش حاجة غير مكتملة النهارده
    notifications.push({ id: BASE_ID + i, title: TITLE, body: BODY, schedule: { at, allowWhileIdle: true } });
  }
  if (notifications.length) await LocalNotifications.schedule({ notifications });
}

/** الويب: الإشعار بيشتغل طول ما التطبيق مفتوح (المتصفح مش بيسمح بجدولة في الخلفية). */
export function startWebReminderLoop(svc: AppService): () => void {
  const check = async () => {
    const s = svc.getSettings();
    if (isNative() || !s.reminderEnabled || typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
    const today = svc.today();
    if (cairoTime() < s.reminderTime) return;
    const flag = 'engaz-last-notified';
    try {
      if (localStorage.getItem(flag) === today) return;
    } catch {
      /* ignore */
    }
    if (dayStats(svc.executionsOn(today)).pending === 0) return;
    try {
      localStorage.setItem(flag, today);
    } catch {
      /* ignore */
    }
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) await reg.showNotification(TITLE, { body: BODY, icon: 'icons/icon-192.png', dir: 'rtl', lang: 'ar' });
    else new Notification(TITLE, { body: BODY, dir: 'rtl', lang: 'ar' });
  };
  const id = setInterval(() => void check(), 30000);
  void check();
  return () => clearInterval(id);
}
