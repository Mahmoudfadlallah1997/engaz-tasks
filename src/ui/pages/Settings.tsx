import { useRef, useState } from 'react';
import { buildBackup, parseBackupText } from '../../domain/backup.ts';
import { executionsToCsv } from '../../domain/csv.ts';
import { formatShort, n } from '../../domain/dates.ts';
import { WEEKDAY_LABEL } from '../../domain/types.ts';
import type { AppData } from '../../domain/types.ts';
import { saveTextFile } from '../../services/backupIO.ts';
import { isNative } from '../../services/native.ts';
import { notificationsSupported, requestPermission } from '../../services/notifications.ts';
import { usePwa } from '../../services/pwa.ts';
import { Modal, useConfirm, useToast } from '../feedback.tsx';
import { useData } from '../hooks.tsx';

declare const __APP_VERSION__: string;

export function SettingsPage() {
  const svc = useData();
  const toast = useToast();
  const confirm = useConfirm();
  const pwa = usePwa();
  const s = svc.getSettings();
  const fileRef = useRef<HTMLInputElement>(null);
  const [problems, setProblems] = useState<string[] | null>(null);
  const [resetOpen, setResetOpen] = useState(false);
  const [newCat, setNewCat] = useState('');
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);

  const setReminder = async (on: boolean) => {
    if (on && !(await requestPermission())) {
      toast('لازم تسمح بالإشعارات من إعدادات الجهاز');
      return;
    }
    await svc.updateSettings({ reminderEnabled: on });
  };

  const exportJson = async () => {
    const text = JSON.stringify(buildBackup(svc.exportData()), null, 2);
    const msg = await saveTextFile(`engaz-backup-${svc.today()}.json`, text, 'application/json');
    await svc.markBackupDone();
    toast(msg);
  };

  const exportCsv = async () => {
    toast(await saveTextFile(`engaz-records-${svc.today()}.csv`, executionsToCsv(svc.allExecutions()), 'text/csv'));
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    const text = await file.text();
    const v = parseBackupText(text);
    if (!v.ok) {
      setProblems(v.errors);
      return;
    }
    const d: AppData = v.data;
    const ok = await confirm({
      title: 'استبدال كل البيانات؟',
      message: `الملف سليم: ${n(d.tasks.length)} مهمة و${n(d.executions.length)} سجل. استيراده هيستبدل كل بياناتك الحالية.`,
      confirmLabel: 'استبدال',
      danger: true,
    });
    if (!ok) return;
    await svc.replaceAll(d);
    toast('تمت استعادة البيانات');
  };

  const lastBackup = s.lastBackupAt ? formatShort(s.lastBackupAt.slice(0, 10)) : 'لم يتم بعد';

  return (
    <>
      <h1 className="page-title">الإعدادات</h1>

      <div className="card stack">
        <div className="field" style={{ margin: 0 }}>
          <span className="label">المظهر</span>
          <div className="seg">
            {([['light', 'فاتح'], ['dark', 'داكن'], ['system', 'تلقائي']] as const).map(([k, l]) => (
              <button key={k} className={s.theme === k ? 'on' : ''} onClick={() => void svc.updateSettings({ theme: k })}>{l}</button>
            ))}
          </div>
        </div>
        <div className="field" style={{ margin: 0 }}>
          <label htmlFor="s-week">بداية الأسبوع</label>
          <select id="s-week" value={s.weekStart} onChange={(e) => void svc.updateSettings({ weekStart: Number(e.target.value) })}>
            {[6, 0, 1].map((d) => <option key={d} value={d}>{WEEKDAY_LABEL[d]}</option>)}
          </select>
        </div>
        <p className="muted small" style={{ margin: 0 }}>المنطقة الزمنية: القاهرة (Africa/Cairo) — بتتغير التواريخ تلقائيًا مع منتصف الليل بتوقيتها.</p>
      </div>

      <h2 className="section-title">التذكيرات</h2>
      <div className="card stack">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <span>تذكير يومي بالمهام غير المكتملة</span>
          <input type="checkbox" className="switch" checked={s.reminderEnabled} disabled={!notificationsSupported()} onChange={(e) => void setReminder(e.target.checked)} aria-label="تفعيل التذكير" />
        </div>
        {s.reminderEnabled && (
          <div className="field" style={{ margin: 0 }}>
            <label htmlFor="s-time">وقت التذكير</label>
            <input id="s-time" type="time" value={s.reminderTime} onChange={(e) => e.target.value && void svc.updateSettings({ reminderTime: e.target.value })} />
          </div>
        )}
        <p className="muted small" style={{ margin: 0 }}>
          {isNative()
            ? 'على أندرويد بيتجدول التذكير للـ ١٤ يوم الجايين كل ما تفتح التطبيق، وبيتخطى اليوم لو كل مهامه اكتملت. بعض الأجهزة بتوقف التنبيهات مع توفير البطارية — استثنِ إنجاز منها لو التنبيه ما وصلش.'
            : 'في المتصفح التذكير بيشتغل طول ما التطبيق مفتوح (المتصفحات مش بتسمح بتنبيهات مجدولة في الخلفية). نسخة أندرويد بتدعم التذكير في الخلفية.'}
        </p>
      </div>

      <h2 className="section-title">التصنيفات</h2>
      <div className="card">
        {svc.getCategories().map((c) => (
          <div className="list-item" key={c.id}>
            <div className="grow" style={{ opacity: c.archived ? 0.5 : 1 }}>{c.name}{c.archived ? ' (مؤرشف)' : ''}</div>
            <button className="btn sm" onClick={() => setRenaming({ id: c.id, name: c.name })}>تعديل</button>
            <button className="btn sm" onClick={() => void svc.setCategoryArchived(c.id, !c.archived)}>{c.archived ? 'استرجاع' : 'أرشفة'}</button>
          </div>
        ))}
        <div className="row" style={{ marginTop: 10 }}>
          <input type="text" value={newCat} onChange={(e) => setNewCat(e.target.value)} placeholder="تصنيف جديد" aria-label="تصنيف جديد" />
          <button
            className="btn primary"
            onClick={async () => {
              try {
                await svc.addCategory(newCat);
                setNewCat('');
              } catch (e) {
                toast((e as Error).message);
              }
            }}
          >
            إضافة
          </button>
        </div>
      </div>

      <h2 className="section-title">النسخ الاحتياطي</h2>
      <div className="card stack">
        <div className="muted small">آخر نسخة احتياطية: {lastBackup}</div>
        <div className="row wrap">
          <button className="btn primary" onClick={() => void exportJson()}>تصدير نسخة JSON</button>
          <button className="btn" onClick={() => fileRef.current?.click()}>استيراد نسخة</button>
          <button className="btn" onClick={() => void exportCsv()}>تصدير السجلات CSV</button>
        </div>
        <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = ''; }} />
        <div className="field" style={{ margin: 0 }}>
          <label htmlFor="s-bk">فكّرني بالنسخ الاحتياطي كل</label>
          <select id="s-bk" value={s.backupReminderDays} onChange={(e) => void svc.updateSettings({ backupReminderDays: Number(e.target.value) })}>
            {[3, 7, 14, 30].map((d) => <option key={d} value={d}>{n(d)} يوم</option>)}
          </select>
        </div>
        <p className="muted small" style={{ margin: 0 }}>الملف بيحتوي كل المهام وكل السجلات التاريخية، ويتم فحصه بالكامل قبل الاستيراد.</p>
      </div>

      <h2 className="section-title">عن التطبيق</h2>
      <div className="card stack">
        <div>إنجاز | ENGAZ — الإصدار {__APP_VERSION__}</div>
        <div className="muted small">نظّم يومك، تابع إنجازك، واصنع فرقًا كل يوم.</div>
        <div className="muted small">النسخة الحالية: {isNative() ? 'تطبيق أندرويد الأصلي' : 'PWA (متصفح)'}</div>
        {!isNative() && pwa.canInstall && <button className="btn primary" onClick={() => void pwa.install()}>تثبيت التطبيق على الجهاز</button>}
        <details>
          <summary style={{ cursor: 'pointer', fontWeight: 600 }}>الفرق بين PWA وتطبيق أندرويد</summary>
          <ul className="muted small" style={{ paddingInlineStart: 18 }}>
            <li>PWA: بتشتغل من المتصفح أو متثبتة، وتعمل بدون إنترنت، لكن مفيش Widget على الشاشة الرئيسية ولا تذكيرات في الخلفية.</li>
            <li>أندرويد: نفس الواجهة داخل تطبيق أصلي، مع Widgets تفاعلية (صغيرة ومتوسطة وكبيرة) وتذكيرات مجدولة.</li>
            <li>البيانات مش بتتزامن بين النسختين تلقائيًا؛ انقلها بالنسخ الاحتياطي (تصدير ثم استيراد).</li>
          </ul>
        </details>
      </div>

      <h2 className="section-title">منطقة الخطر</h2>
      <div className="card">
        <button className="btn danger" onClick={() => setResetOpen(true)}>إعادة ضبط كل البيانات</button>
      </div>

      {problems && (
        <Modal title="الملف غير صالح" onClose={() => setProblems(null)} footer={<button className="btn primary" onClick={() => setProblems(null)}>تمام</button>}>
          <ul>{problems.map((p, i) => <li key={i}>{p}</li>)}</ul>
          <p className="muted small">لم يتم تغيير أي بيانات.</p>
        </Modal>
      )}

      {renaming && (
        <Modal
          title="تعديل التصنيف"
          onClose={() => setRenaming(null)}
          footer={
            <>
              <button className="btn" onClick={() => setRenaming(null)}>إلغاء</button>
              <button className="btn primary" onClick={() => { void svc.renameCategory(renaming.id, renaming.name); setRenaming(null); }}>حفظ</button>
            </>
          }
        >
          <input type="text" value={renaming.name} onChange={(e) => setRenaming({ ...renaming, name: e.target.value })} aria-label="اسم التصنيف" />
          <p className="muted small">الاسم الجديد بيظهر من اليوم، وسجلات الأيام السابقة بتحتفظ بالاسم القديم.</p>
        </Modal>
      )}

      {resetOpen && <ResetDialog onClose={() => setResetOpen(false)} onDone={() => toast('تمت إعادة الضبط')} />}
    </>
  );
}

function ResetDialog({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const svc = useData();
  const [text, setText] = useState('');
  return (
    <Modal
      title="إعادة ضبط كل البيانات"
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>إلغاء</button>
          <button
            className="btn danger"
            disabled={text.trim() !== 'حذف'}
            onClick={async () => {
              await svc.reset();
              onDone();
              onClose();
            }}
          >
            حذف نهائي
          </button>
        </>
      }
    >
      <p>هيتم مسح كل المهام والسجلات التاريخية نهائيًا ولا يمكن التراجع. يُفضّل تصدير نسخة احتياطية أولًا.</p>
      <div className="field">
        <label htmlFor="r-t">اكتب كلمة «حذف» للتأكيد</label>
        <input id="r-t" type="text" value={text} onChange={(e) => setText(e.target.value)} />
      </div>
    </Modal>
  );
}
