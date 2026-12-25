import {
  CalendarEvent, ChecklistItem, Comment, ExternalPartner, Label, Member, Project, SessionUser, Vehicle,
} from '../types';
import {
  mockCalendarEvents, mockExternalPartners, mockLabels, mockMembers, mockProjects, mockVehicles,
} from '../data/mockData';

export interface AppData {
  members: Member[];
  projects: Project[];
  externalPartners: ExternalPartner[];
  labels: Label[];
  calendarEvents: CalendarEvent[];
  vehicles: Vehicle[];
  checklists: Record<string, ChecklistItem[]>;
  comments: Record<string, Comment[]>;
}

export const DATA_KEYS = [
  'members', 'projects', 'externalPartners', 'labels', 'calendarEvents', 'vehicles', 'checklists', 'comments',
] as const satisfies readonly (keyof AppData)[];

const LOCAL_KEY = 'koji-data-v1'; // この端末だけで使うときの本体
const DB_CACHE_KEY = 'koji-db-cache-v1'; // DB接続時の写し（圏外で見るため）
const LEGACY_EVENTS_KEY = 'calendar-events';

export const emptyData = (): AppData => ({
  members: [], projects: [], externalPartners: [], labels: [],
  calendarEvents: [], vehicles: [], checklists: {}, comments: {},
});

export const sampleData = (): AppData => ({
  members: mockMembers,
  projects: mockProjects,
  externalPartners: mockExternalPartners,
  labels: mockLabels,
  calendarEvents: mockCalendarEvents,
  vehicles: mockVehicles,
  checklists: {},
  comments: {},
});

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** 保存データ・バックアップを読み込める形に整える。形が違えば null */
export const parseData = (value: unknown): AppData | null => {
  if (!isRecord(value) || !Array.isArray(value.projects) || !Array.isArray(value.members)) return null;
  const list = <T,>(key: keyof AppData): T[] => (Array.isArray(value[key]) ? (value[key] as T[]) : []);
  const looksValid = [...value.projects, ...value.members].every(
    (item) => isRecord(item) && typeof item.id === 'string' && typeof item.name === 'string'
  );
  if (!looksValid) return null;
  return {
    members: list<Member>('members').map((m) => ({
      ...m,
      qualifications: m.qualifications ?? [],
      availableAreas: m.availableAreas ?? [],
      availableHours: m.availableHours ?? { start: '08:00', end: '17:00' },
    })),
    projects: list<Project>('projects').map((p) => ({
      ...p,
      workTime: p.workTime ?? { start: '08:00', end: '17:00' },
      assignedMembers: p.assignedMembers ?? [],
      externalPartners: p.externalPartners ?? [],
      labelIds: p.labelIds ?? [],
    })),
    externalPartners: list<ExternalPartner>('externalPartners'),
    labels: list<Label>('labels'),
    calendarEvents: list<CalendarEvent>('calendarEvents').map((e) => ({ ...e, memberIds: e.memberIds ?? [] })),
    vehicles: list<Vehicle>('vehicles'),
    checklists: isRecord(value.checklists) ? (value.checklists as AppData['checklists']) : {},
    comments: isRecord(value.comments) ? (value.comments as AppData['comments']) : {},
  };
};

const read = (key: string): unknown => {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

const write = (key: string, data: AppData): boolean => {
  try {
    window.localStorage.setItem(key, JSON.stringify(data));
    return true;
  } catch {
    return false; // 容量超過・プライベートモードなど
  }
};

export const loadLocal = (): AppData => {
  const stored = parseData(read(LOCAL_KEY));
  if (stored) return stored;
  // 旧バージョンは予定だけを保存していたので引き継ぐ
  const legacy = read(LEGACY_EVENTS_KEY);
  const sample = sampleData();
  return Array.isArray(legacy)
    ? { ...sample, calendarEvents: (legacy as CalendarEvent[]).map((e) => ({ ...e, memberIds: e.memberIds ?? [] })) }
    : sample;
};

export const saveLocal = (data: AppData): boolean => write(LOCAL_KEY, data);
export const loadDbCache = (): AppData | null => parseData(read(DB_CACHE_KEY));
export const saveDbCache = (data: AppData): boolean => write(DB_CACHE_KEY, data);

const SESSION_KEY = 'koji-session'; // 圏外のときに誰の画面かを知るため。ログインの鍵は含まない

export const loadSession = (): SessionUser | null => {
  const value = read(SESSION_KEY);
  return isRecord(value) && typeof value.id === 'string' ? (value as unknown as SessionUser) : null;
};

export const saveSession = (user: SessionUser): void => {
  try {
    window.localStorage.setItem(SESSION_KEY, JSON.stringify(user));
  } catch {
    // 圏外で開けなくなるだけなので続行する
  }
};

/** ログアウトしたら、この端末に残した他人に見られては困るデータを消す */
export const clearPersonalData = (): void => {
  try {
    [DB_CACHE_KEY, SESSION_KEY, 'my-member-id'].forEach((key) => window.localStorage.removeItem(key));
  } catch {
    // 保存自体ができない環境なら、消すものもない
  }
};
