import '@fontsource/cairo/arabic-400.css';
import '@fontsource/cairo/arabic-600.css';
import '@fontsource/cairo/arabic-700.css';
import '@fontsource/cairo/latin-400.css';
import '@fontsource/cairo/latin-700.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import { createService, wireRuntime } from './services/bootstrap.ts';
import { initPwa } from './services/pwa.ts';
import { ServiceContext } from './ui/hooks.tsx';
import './styles.css';

async function start() {
  initPwa();
  const root = document.getElementById('root')!;
  try {
    const svc = await createService();
    wireRuntime(svc);
    createRoot(root).render(
      <StrictMode>
        <ServiceContext.Provider value={svc}>
          <App />
        </ServiceContext.Provider>
      </StrictMode>,
    );
  } catch (e) {
    console.error(e);
    root.innerHTML = '<p style="padding:24px;font-family:sans-serif">تعذر فتح قاعدة البيانات المحلية. تأكد أن التخزين غير معطل في المتصفح ثم أعد المحاولة.</p>';
  } finally {
    document.getElementById('splash')?.remove();
  }
}

void start();
