import { create } from 'zustand';
import { ApiError } from '../lib/api';

export type SaveState = 'idle' | 'saving' | 'error';

interface SyncState {
  state: SaveState;
  message: string;
}

export const useSync = create<SyncState>(() => ({ state: 'idle', message: '' }));

let onRejected: (message: string) => void = () => {};
/** 権限がないなど、送り直しても通らない変更をサーバーに断られたときの処理 */
export const setRejectedHandler = (handler: (message: string) => void): void => {
  onRejected = handler;
};

type Job = () => Promise<unknown>;

const DEBOUNCE_MS = 400;
const queue = new Map<string, Job>();
let timer: ReturnType<typeof setTimeout> | undefined;
let running: Promise<void> | null = null;

const drain = async (): Promise<void> => {
  while (queue.size > 0) {
    const [key, job] = queue.entries().next().value as [string, Job];
    queue.delete(key);
    try {
      await job();
    } catch (error) {
      if (error instanceof ApiError && error.status >= 400 && error.status < 500) {
        if (error.status === 401) return; // ログイン画面に移る処理は api 側で行う
        onRejected(error.message);
        continue;
      }
      // 失敗した変更は捨てずに残し、再試行できるようにする（後から来た新しい変更を優先）
      if (!queue.has(key)) queue.set(key, job);
      useSync.setState({ state: 'error', message: error instanceof Error ? error.message : String(error) });
      return;
    }
  }
  useSync.setState({ state: 'idle', message: '' });
};

export const flush = (): Promise<void> => {
  clearTimeout(timer);
  if (!running) {
    running = drain().finally(() => {
      running = null;
    });
  }
  return running;
};

/** 同じ対象への連続した変更は最後の1回にまとめて送る。順番は守る */
export const enqueue = (key: string, job: Job): void => {
  queue.delete(key);
  queue.set(key, job);
  useSync.setState({ state: 'saving', message: '' });
  clearTimeout(timer);
  timer = setTimeout(() => void flush(), DEBOUNCE_MS);
};

/** ログアウト時に、送れていない変更を捨てる */
export const discardPending = (): void => {
  queue.clear();
  clearTimeout(timer);
  useSync.setState({ state: 'idle', message: '' });
};

export const hasPendingChanges = (): boolean => queue.size > 0 || running !== null;

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', () => {
    if (queue.size > 0) void flush();
  });
  window.addEventListener('online', () => {
    if (queue.size > 0) void flush();
  });
}
