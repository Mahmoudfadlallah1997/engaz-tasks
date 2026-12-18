import { useEffect, useState } from 'react';
import { diffDays } from './domain/dates.ts';
import { usePwa } from './services/pwa.ts';
import { Feedback } from './ui/feedback.tsx';
import { useData } from './ui/hooks.tsx';
import { CalendarIcon, ChartIcon, HistoryIcon, HomeIcon, SettingsIcon } from './ui/icons.tsx';
import { CalendarPage } from './ui/pages/Calendar.tsx';
import { HistoryPage } from './ui/pages/History.tsx';
import { Home } from './ui/pages/Home.tsx';
import { SettingsPage } from './ui/pages/Settings.tsx';
import { StatsPage } from './ui/pages/Stats.tsx';

const ROUTES = [
  { id: 'home', label: 'الرئيسية', icon: <HomeIcon /> },
  { id: 'calendar', label: 'التقويم', icon: <CalendarIcon /> },
  { id: 'history', label: 'السجل', icon: <HistoryIcon /> },
  { id: 'stats', label: 'الإحصائيات', icon: <ChartIcon /> },
  { id: 'settings', label: 'الإعدادات', icon: <SettingsIcon /> },
] as const;
type RouteId = (typeof ROUTES)[number]['id'];

function readRoute(): RouteId {
  const h = location.hash.replace(/^#\/?/, '');
  return (ROUTES.find((r) => r.id === h)?.id ?? 'home') as RouteId;
}

export function App() {
  const svc = useData();
  const pwa = usePwa();
  const [route, setRoute] = useState<RouteId>(readRoute());
  const [dismissed, setDismissed] = useState(false);
  const settings = svc.getSettings();

  useEffect(() => {
    const h = () => setRoute(readRoute());
    window.addEventListener('hashchange', h);
    return () => window.removeEventListener('hashchange', h);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = settings.theme;
    const dark = settings.theme === 'dark' || (settings.theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#101615' : '#0f766e');
  }, [settings.theme]);

  const go = (id: RouteId) => {
    location.hash = `#/${id}`;
    window.scrollTo({ top: 0 });
  };

  // تذكير بالنسخ الاحتياطي
  const tasks = svc.listTasks();
  let backupDue = false;
  if (tasks.length > 0) {
    const base = settings.lastBackupAt?.slice(0, 10) ?? tasks.reduce((m, t) => (t.createdAt < m ? t.createdAt : m), tasks[0].createdAt).slice(0, 10);
    backupDue = diffDays(base, svc.today()) >= settings.backupReminderDays;
  }

  return (
    <Feedback>
      <main className="app">
        {pwa.updateReady && (
          <div className="banner">
            <span className="grow">يوجد إصدار جديد من إنجاز.</span>
            <button className="btn primary sm" onClick={pwa.update}>تحديث الآن</button>
          </div>
        )}
        {backupDue && !dismissed && route !== 'settings' && (
          <div className="banner">
            <span className="grow">حان وقت عمل نسخة احتياطية من بياناتك.</span>
            <button className="btn sm" onClick={() => go('settings')}>نسخ احتياطي</button>
            <button className="btn ghost sm" onClick={() => setDismissed(true)}>لاحقًا</button>
          </div>
        )}
        {route === 'home' && <Home />}
        {route === 'calendar' && <CalendarPage />}
        {route === 'history' && <HistoryPage />}
        {route === 'stats' && <StatsPage />}
        {route === 'settings' && <SettingsPage />}
      </main>
      <nav className="nav" aria-label="التنقل الرئيسي">
        <div className="nav-inner">
          {ROUTES.map((r) => (
            <button key={r.id} className={route === r.id ? 'on' : ''} onClick={() => go(r.id)} aria-current={route === r.id ? 'page' : undefined}>
              {r.icon}
              <span>{r.label}</span>
            </button>
          ))}
        </div>
      </nav>
    </Feedback>
  );
}
