import { useSyncExternalStore } from 'react';
import { isNative } from './native.ts';

interface InstallEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let deferred: InstallEvent | null = null;
let waiting: ServiceWorker | null = null;
let ver = 0;
const listeners = new Set<() => void>();
const notify = () => {
  ver++;
  listeners.forEach((l) => l());
};

export function initPwa(): void {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e as InstallEvent;
    notify();
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    notify();
  });

  if (!('serviceWorker' in navigator) || !import.meta.env.PROD || isNative()) return;

  navigator.serviceWorker
    .register(`${import.meta.env.BASE_URL}sw.js`)
    .then((reg) => {
      const check = () => {
        if (reg.waiting && navigator.serviceWorker.controller) {
          waiting = reg.waiting;
          notify();
        }
      };
      check();
      reg.addEventListener('updatefound', () => {
        const w = reg.installing;
        w?.addEventListener('statechange', () => {
          if (w.state === 'installed') check();
        });
      });
      setInterval(() => void reg.update().catch(() => undefined), 60 * 60 * 1000);
    })
    .catch((e) => console.error('SW registration failed', e));

  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloading) return;
    reloading = true;
    location.reload();
  });
}

export function usePwa() {
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => ver,
  );
  return {
    canInstall: deferred !== null,
    updateReady: waiting !== null,
    install: async () => {
      if (!deferred) return;
      await deferred.prompt();
      await deferred.userChoice;
      deferred = null;
      notify();
    },
    update: () => waiting?.postMessage('SKIP_WAITING'),
  };
}
