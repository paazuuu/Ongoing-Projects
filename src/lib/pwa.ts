import { useSyncExternalStore } from 'react';
import { toast } from 'sonner';

// ---- 新しい版の確認 ---------------------------------------------------------

const CHECK_INTERVAL_MS = 30 * 60_000;

const offerUpdate = (worker: ServiceWorker): void => {
  toast('新しい版があります', {
    id: 'app-update',
    description: '入力中の内容があれば、保存してから更新してください',
    duration: Infinity,
    action: { label: '更新', onClick: () => worker.postMessage('update-now') },
    // 閉じても、次に開いたときにまた知らせる
    cancel: { label: 'あとで', onClick: () => {} },
  });
};

export const registerServiceWorker = async (): Promise<void> => {
  if (!('serviceWorker' in navigator)) return;
  const hadController = Boolean(navigator.serviceWorker.controller);
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    // 初めて入ったときは読み込み直す必要がない
    if (!hadController || reloading) return;
    reloading = true;
    window.location.reload();
  });

  const registration = await navigator.serviceWorker.register('/sw.js');
  const watch = (worker: ServiceWorker | null): void => {
    worker?.addEventListener('statechange', () => {
      if (worker.state === 'installed' && navigator.serviceWorker.controller) offerUpdate(worker);
    });
  };
  if (registration.waiting && navigator.serviceWorker.controller) offerUpdate(registration.waiting);
  registration.addEventListener('updatefound', () => watch(registration.installing));

  // ホーム画面から使うと何日も開きっぱなしになるので、画面に戻ってきたときに確かめる
  let lastCheck = Date.now();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || Date.now() - lastCheck < CHECK_INTERVAL_MS) return;
    lastCheck = Date.now();
    registration.update().catch(() => {}); // 圏外なら次の機会に
  });
};

// ---- ホーム画面への追加 -----------------------------------------------------

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export type Platform = 'ios' | 'android' | 'desktop';

const ua = navigator.userAgent;
// iPad は Mac と名乗るので、指で触れる Mac は iPad とみなす
export const platform: Platform =
  /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ? 'ios' : /Android/.test(ua) ? 'android' : 'desktop';

export const isLineBrowser = / Line\//.test(ua);
/** LINE などのアプリの中で開いた画面。ホーム画面に追加できず、ログインもそのアプリの中だけになる */
export const isInAppBrowser = isLineBrowser || /FBAN|FBAV|Instagram|MicroMessenger/.test(ua);

let promptEvent: InstallPromptEvent | null = null;
let installed = false;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

const standalone = window.matchMedia('(display-mode: standalone)');
standalone.addEventListener('change', notify);
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault(); // ブラウザの小さな表示の代わりに、アプリ内の案内から出す
  promptEvent = e as InstallPromptEvent;
  notify();
});
window.addEventListener('appinstalled', () => {
  installed = true;
  promptEvent = null;
  notify();
});

const isInstalled = (): boolean => installed || standalone.matches || (navigator as { standalone?: boolean }).standalone === true;

type InstallState = 'installed' | 'promptable' | 'manual';
const installState = (): InstallState => (isInstalled() ? 'installed' : promptEvent ? 'promptable' : 'manual');

export const useInstallState = (): InstallState =>
  useSyncExternalStore((onChange) => {
    listeners.add(onChange);
    return () => listeners.delete(onChange);
  }, installState);

export const promptInstall = async (): Promise<boolean> => {
  const event = promptEvent;
  if (!event) return false;
  promptEvent = null; // 同じ確認は1回しか出せない
  await event.prompt();
  const { outcome } = await event.userChoice;
  notify();
  return outcome === 'accepted';
};
