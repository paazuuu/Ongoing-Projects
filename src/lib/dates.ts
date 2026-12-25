// 日付は 'YYYY-MM-DD'（ローカルタイム）の文字列キーで扱う。
// toISOString() はUTCになり、日本では朝9時まで前日になってしまうため使わない。

export const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土'];

const pad2 = (n: number): string => String(n).padStart(2, '0');

export const toDateKey = (d: Date): string =>
  `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

export const parseKey = (key: string): Date => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
};

export const isDateKey = (value: string | null | undefined): value is string =>
  Boolean(value && /^\d{4}-\d{2}-\d{2}$/.test(value) && toDateKey(parseKey(value)) === value);

export const todayKey = (): string => toDateKey(new Date());

export const addDays = (key: string, days: number): string => {
  const d = parseKey(key);
  d.setDate(d.getDate() + days);
  return toDateKey(d);
};

export const diffDays = (from: string, to: string): number =>
  Math.round((parseKey(to).getTime() - parseKey(from).getTime()) / 86_400_000);

export const eachDay = (start: string, end: string): string[] => {
  const days: string[] = [];
  for (let key = start; key <= end && days.length < 1000; key = addDays(key, 1)) days.push(key);
  return days;
};

export const weekday = (key: string): number => parseKey(key).getDay();

/** 12/24(木) */
export const formatShort = (key: string): string => {
  const d = parseKey(key);
  return `${d.getMonth() + 1}/${d.getDate()}(${WEEKDAYS[d.getDay()]})`;
};

/** 12月24日(木) */
export const formatDay = (key: string): string => {
  const d = parseKey(key);
  return `${d.getMonth() + 1}月${d.getDate()}日(${WEEKDAYS[d.getDay()]})`;
};

/** 2026年12月24日(木) */
export const formatFull = (key: string): string => `${parseKey(key).getFullYear()}年${formatDay(key)}`;

export const formatRange = (start: string, end: string): string =>
  start === end ? formatShort(start) : `${formatShort(start)}〜${formatShort(end)}`;

export const relativeDay = (key: string): string => {
  const diff = diffDays(todayKey(), key);
  if (diff === 0) return '今日';
  if (diff === 1) return '明日';
  if (diff === -1) return '昨日';
  return diff > 0 ? `${diff}日後` : `${-diff}日前`;
};

export const monthTitle = (year: number, month: number): string => `${year}年${month + 1}月`;

export const monthDays = (year: number, month: number): string[] =>
  eachDay(toDateKey(new Date(year, month, 1)), toDateKey(new Date(year, month + 1, 0)));

/** 日曜始まりの週ごとに区切った、その月を覆うカレンダー */
export const monthWeeks = (year: number, month: number): string[][] => {
  const first = toDateKey(new Date(year, month, 1));
  const last = toDateKey(new Date(year, month + 1, 0));
  const days = eachDay(addDays(first, -weekday(first)), addDays(last, 6 - weekday(last)));
  const weeks: string[][] = [];
  for (let i = 0; i < days.length; i += 7) weeks.push(days.slice(i, i + 7));
  return weeks;
};
