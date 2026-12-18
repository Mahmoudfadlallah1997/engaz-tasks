import { EngazNative } from '../services/native.ts';
import type { AppData } from '../domain/types.ts';
import { MemoryStorage } from './memory.ts';
import type { Changes } from './types.ts';

/**
 * تخزين نسخة Android: مصدر البيانات الموحد هو ملف داخل التطبيق يديره كود Kotlin (نفس مكان
 * ما الـ Widget بتقرا منه لقطتها). الحالة في الذاكرة وبتتكتب على الملف بعد ثانية من آخر تغيير.
 */
export class NativeStorage extends MemoryStorage {
  private loaded = false;
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    super();
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') void this.persist();
      });
    }
  }

  async load(): Promise<AppData | null> {
    if (!this.loaded) {
      const { value } = await EngazNative.getState();
      if (value) await super.replaceAll(JSON.parse(value) as AppData);
      this.loaded = true;
    }
    return super.load();
  }

  private schedule(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.persist(), 800);
  }

  async persist(): Promise<void> {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    if (this.data) await EngazNative.setState({ value: JSON.stringify(this.data) });
  }

  async apply(c: Changes): Promise<void> {
    await super.apply(c);
    this.schedule();
  }

  async replaceAll(d: AppData): Promise<void> {
    await super.replaceAll(d);
    await this.persist();
  }

  async clear(): Promise<void> {
    await super.clear();
    if (this.timer) clearTimeout(this.timer);
    await EngazNative.clearState();
  }
}
