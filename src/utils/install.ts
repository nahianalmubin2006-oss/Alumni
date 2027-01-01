import { useSyncExternalStore } from 'react';

interface InstallPrompt extends Event { prompt: () => Promise<void> }
let waiting: InstallPrompt | null = null;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((listener) => listener());

/** Chrome offers the installation only once, early on. It is kept until someone asks for it. */
export function watchInstall() {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    waiting = event as InstallPrompt;
    tell();
  });
  window.addEventListener('appinstalled', () => { waiting = null; tell(); });
}

const isOpenAsApp = () => window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
const state = (): '' | 'ask' | 'iphone' => (isOpenAsApp() ? '' : waiting ? 'ask' : /iPhone|iPad/.test(navigator.userAgent) && /Safari/.test(navigator.userAgent) && !/CriOS|FxiOS|FBAN|FBAV|Instagram/.test(navigator.userAgent) ? 'iphone' : '');

/** How this phone can keep the site next to its apps, if it can. */
export const useInstall = () => useSyncExternalStore((listener) => { listeners.add(listener); return () => listeners.delete(listener); }, state);
export async function install() {
  await waiting?.prompt();
  waiting = null;
  tell();
}
