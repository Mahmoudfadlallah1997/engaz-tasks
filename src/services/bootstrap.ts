import { IdbStorage } from '../storage/idb.ts';
import { NativeStorage } from '../storage/native.ts';
import type { WidgetAction } from '../domain/widgetSnapshot.ts';
import { AppService } from './appService.ts';
import { EngazNative, isNative } from './native.ts';
import { rescheduleNative, startWebReminderLoop } from './notifications.ts';

export async function createService(): Promise<AppService> {
  const svc = new AppService(isNative() ? new NativeStorage() : new IdbStorage());
  await svc.init();
  return svc;
}

function debounce(fn: () => void, ms: number): () => void {
  let t: ReturnType<typeof setTimeout> | null = null;
  return () => {
    if (t) clearTimeout(t);
    t = setTimeout(fn, ms);
  };
}

async function drainWidget(svc: AppService): Promise<void> {
  try {
    const { value } = await EngazNative.drainQueue();
    const actions = JSON.parse(value || '[]') as WidgetAction[];
    if (actions.length) await svc.applyWidgetActions(actions);
    const open = await EngazNative.consumeOpenKey();
    if (open.value) window.dispatchEvent(new CustomEvent('engaz-open-task', { detail: open.value }));
  } catch (e) {
    console.error('widget sync', e);
  }
}

/** ربط سلوك التشغيل: تغيير اليوم، مزامنة الـ Widget، التذكيرات */
export function wireRuntime(svc: AppService): void {
  const tick = () => void svc.rollover();
  setInterval(tick, 30000);

  if (isNative()) {
    const publish = debounce(() => {
      void EngazNative.setSnapshot({ value: JSON.stringify(svc.widgetSnapshot()) });
      void rescheduleNative(svc);
    }, 700);
    svc.subscribe(publish);
    void drainWidget(svc).then(publish);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        tick();
        void drainWidget(svc);
      }
    });
  } else {
    startWebReminderLoop(svc);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') tick();
    });
  }
}
