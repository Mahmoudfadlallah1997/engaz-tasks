import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { isNative } from './native.ts';

/** حفظ ملف نصي: تنزيل في المتصفح، أو مشاركة/حفظ عبر نظام Android */
export async function saveTextFile(filename: string, text: string, mime: string): Promise<string> {
  if (isNative()) {
    const r = await Filesystem.writeFile({ path: filename, data: text, directory: Directory.Cache, encoding: Encoding.UTF8 });
    try {
      await Share.share({ title: filename, url: r.uri, dialogTitle: 'احفظ الملف أو شاركه' });
    } catch {
      // المستخدم قفل نافذة المشاركة
    }
    return 'تم تجهيز الملف — اختر مكان الحفظ من القائمة';
  }
  const blob = new Blob([text], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return 'تم تنزيل الملف';
}

export function stampedName(prefix: string, ext: string, date: string): string {
  return `${prefix}-${date}.${ext}`;
}
