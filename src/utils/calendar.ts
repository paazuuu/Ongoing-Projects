import { CalendarEvent } from '../types';

// TIMETREE風のカラーラベル候補
export const EVENT_COLORS: { label: string; value: string }[] = [
  { label: 'レッド', value: '#ef4444' },
  { label: 'オレンジ', value: '#f59e0b' },
  { label: 'グリーン', value: '#10b981' },
  { label: 'ブルー', value: '#3b82f6' },
  { label: 'パープル', value: '#a855f7' },
  { label: 'ピンク', value: '#ec4899' },
  { label: 'ティール', value: '#14b8a6' },
  { label: 'グレー', value: '#6b7280' },
];

export const formatEventTimeLabel = (event: CalendarEvent): string => {
  if (event.isAllDay) return '終日';
  const start = event.startTime ?? '';
  const end = event.endTime ?? '';
  if (start && end) return `${start}-${end}`;
  return start || end || '';
};
