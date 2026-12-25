import { create } from 'zustand';

export type SaveState = 'idle' | 'saving' | 'error';

interface SyncState {
  state: SaveState;
  message: string;
}

export const useSync = create<SyncState>(() => ({ state: 'idle', message: '' }));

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

export const hasPendingChanges = (): boolean => queue.size > 0 || running !== null;

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', () => {
    if (queue.size > 0) void flush();
  });
  window.addEventListener('online', () => {
    if (queue.size > 0) void flush();
  });
}
