import { create } from 'zustand';
import { toast } from 'sonner';
import { CalendarEvent } from '../types';

interface EventDraft {
  event?: CalendarEvent; // あれば編集
  date?: string;
  memberIds?: string[];
  eventType?: string;
}

interface UiState {
  paletteOpen: boolean;
  eventDraft: EventDraft | null;
}

export const useUi = create<UiState>(() => ({ paletteOpen: false, eventDraft: null }));

export const openPalette = (): void => useUi.setState({ paletteOpen: true });
export const openEvent = (eventDraft: EventDraft): void => useUi.setState({ eventDraft });
export const closeEvent = (): void => useUi.setState({ eventDraft: null });

/** 確認ダイアログで止める代わりに、すぐ実行して「元に戻す」を出す */
export const toastUndo = (message: string, undo: () => void): void => {
  toast(message, { action: { label: '元に戻す', onClick: undo }, duration: 8000 });
};
