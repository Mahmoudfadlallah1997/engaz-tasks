import { Capacitor, registerPlugin } from '@capacitor/core';

/** الجسر مع كود Kotlin (EngazNativePlugin). موجود فقط في نسخة Android. */
export interface EngazNativePlugin {
  getState(): Promise<{ value: string | null }>;
  setState(opts: { value: string }): Promise<void>;
  clearState(): Promise<void>;
  /** لقطة الـ Widget (JSON) — بتتخزن وتتحدّث بيها كل الـ Widgets */
  setSnapshot(opts: { value: string }): Promise<void>;
  /** إنجازات تمت من الـ Widget ولم تُطبَّق بعد (JSON array) */
  drainQueue(): Promise<{ value: string }>;
  /** مفتاح مهمة طلب المستخدم فتحها من الـ Widget */
  consumeOpenKey(): Promise<{ value: string | null }>;
}

export const isNative = (): boolean => Capacitor.isNativePlatform();

export const EngazNative = registerPlugin<EngazNativePlugin>('EngazNative');
