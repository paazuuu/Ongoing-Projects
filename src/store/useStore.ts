import { useMemo } from 'react';
import { create } from 'zustand';
import { toast } from 'sonner';
import {
  CalendarEvent, ChecklistItem, Comment, ExternalPartner, Label, Member, Project, SessionUser, Vehicle,
} from '../types';
import { api, isApiAvailable, setSignedOutHandler } from '../lib/api';
import { newId } from '../lib/id';
import { findConflicts } from '../utils/conflicts';
import {
  AppData, clearPersonalData, DATA_KEYS, emptyData, loadDbCache, loadLocal, loadSession, sampleData, saveDbCache,
  saveLocal, saveSession,
} from './storage';
import { discardPending, enqueue, flush, hasPendingChanges, setRejectedHandler, useSync } from './sync';

/**
 * loading: 起動中 / local: この端末に保存 / db: サーバーに保存 /
 * offline: 前回はDBに接続していたが今は繋がらない（閲覧のみ） / signedOut: ログインが必要
 */
export type Mode = 'loading' | 'local' | 'db' | 'offline' | 'signedOut';

interface Store extends AppData {
  mode: Mode;
  user: SessionUser | null; // local のときは null（端末の持ち主が全部を操作できる）
  needsSetup: boolean; // 管理者がまだ1人もいない
}

const LAST_MODE_KEY = 'koji-last-mode';

export const useStore = create<Store>(() => ({ ...emptyData(), mode: 'loading', user: null, needsSetup: false }));

const now = (): string => new Date().toISOString();
const get = useStore.getState;

export const snapshot = (): AppData => {
  const state = get();
  return Object.fromEntries(DATA_KEYS.map((k) => [k, state[k]])) as unknown as AppData;
};

// 画面に出ている内容が実際とずれるので、読み込み直して正しい状態に戻す
setRejectedHandler((message) => {
  toast.error(`保存できませんでした: ${message}`);
  void boot();
});

let saveTimer: ReturnType<typeof setTimeout> | undefined;

// ---- 起動と保存 -------------------------------------------------------------

const rememberMode = (mode: 'db' | 'local'): void => {
  try {
    window.localStorage.setItem(LAST_MODE_KEY, mode);
  } catch {
    // 保存できなくても動作に支障はない
  }
};

const lastModeWasDb = (): boolean => {
  try {
    return window.localStorage.getItem(LAST_MODE_KEY) === 'db';
  } catch {
    return false;
  }
};

const loadFromDb = async (): Promise<AppData> => {
  const [members, projects, externalPartners, labels, calendarEvents, vehicles] = await Promise.all([
    api.get<Member[]>('/api/members'),
    api.get<Project[]>('/api/projects'),
    api.get<ExternalPartner[]>('/api/external-partners'),
    api.get<Label[]>('/api/labels'),
    api.get<CalendarEvent[]>('/api/calendar-events'),
    api.get<Vehicle[]>('/api/vehicles'),
  ]);
  return { members, projects, externalPartners, labels, calendarEvents, vehicles, checklists: {}, comments: {} };
};

/** 画面とこの端末から、見えていたデータをすべて消す */
const toSignedOut = (needsSetup = false): void => {
  discardPending();
  clearTimeout(saveTimer);
  saveTimer = undefined;
  clearPersonalData();
  useStore.setState({ ...emptyData(), mode: 'signedOut', user: null, needsSetup });
};

setSignedOutHandler(() => {
  if (get().mode === 'db') toSignedOut();
});

export const signOut = async (): Promise<void> => {
  await flush();
  await api.post('/api/auth/logout', {});
  toSignedOut();
};

export const boot = async (): Promise<void> => {
  if (await isApiAvailable()) {
    try {
      const { user, needsSetup } = await api.get<{ user: SessionUser | null; needsSetup: boolean }>('/api/auth/me');
      rememberMode('db');
      if (!user) {
        toSignedOut(needsSetup);
        return;
      }
      const data = await loadFromDb();
      saveSession(user);
      useStore.setState({ ...data, mode: 'db', user, needsSetup: false });
      saveDbCache(data);
      return;
    } catch {
      // 読み込みに失敗したら下の offline / local に進む
    }
  }
  if (lastModeWasDb()) {
    // ここで端末内のデータに切り替えると、別のデータを本物と誤解して編集してしまう
    useStore.setState({ ...(loadDbCache() ?? emptyData()), mode: 'offline', user: loadSession() });
  } else {
    useStore.setState({ ...loadLocal(), mode: 'local' });
    // この端末が唯一の保存先なので、容量不足などでブラウザに消されないよう頼んでおく
    void navigator.storage?.persist?.().catch(() => {});
  }
};

const writeToDevice = (): void => {
  clearTimeout(saveTimer);
  saveTimer = undefined;
  const { mode } = get();
  if (mode === 'local') {
    const saved = saveLocal(snapshot());
    useSync.setState(
      saved ? { state: 'idle', message: '' } : { state: 'error', message: 'この端末の保存領域がいっぱいです' }
    );
  } else if (mode === 'db') {
    saveDbCache(snapshot());
  }
};

useStore.subscribe((state, prev) => {
  if (state.mode !== 'local' && state.mode !== 'db') return;
  if (DATA_KEYS.every((k) => state[k] === prev[k])) return;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(writeToDevice, 200);
});

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', () => {
    if (saveTimer) writeToDevice();
  });
  window.addEventListener('beforeunload', (e) => {
    if (hasPendingChanges()) e.preventDefault();
  });
}

const push = (key: string, job: () => Promise<unknown>): void => {
  if (get().mode === 'db') enqueue(key, job);
};

/** 閲覧のみのときは変更させない */
export const isReadOnly = (): boolean => get().mode !== 'local' && get().mode !== 'db';

// ---- 一覧の共通操作 ---------------------------------------------------------

const upsert = <T extends { id: string }>(list: T[], item: T): T[] =>
  list.some((x) => x.id === item.id) ? list.map((x) => (x.id === item.id ? item : x)) : [...list, item];

// 送信時点の最新の内容を送る（送信待ちの間に変わっていてもよいように）
const pushLatest = (
  kind: 'members' | 'projects' | 'externalPartners' | 'vehicles',
  path: string,
  id: string
): void =>
  push(`${kind}:${id}`, async () => {
    const item = (get()[kind] as { id: string }[]).find((x) => x.id === id);
    if (item) await api.put(path, item);
  });

// ---- 案件 -------------------------------------------------------------------

export const saveProject = (project: Project): void => {
  if (isReadOnly()) return;
  useStore.setState((s) => ({ projects: upsert(s.projects, { ...project, updatedAt: now() }) }));
  pushLatest('projects', '/api/projects', project.id);
};

export const updateProject = (id: string, change: Partial<Project> | ((p: Project) => Partial<Project>)): void => {
  const project = get().projects.find((p) => p.id === id);
  if (!project) return;
  saveProject({ ...project, ...(typeof change === 'function' ? change(project) : change) });
};

export const newProject = (data: Omit<Project, 'id' | 'createdAt' | 'updatedAt' | 'isActive'>): Project => ({
  ...data,
  id: newId('project'),
  isActive: true,
  createdAt: now(),
  updatedAt: now(),
});

export const assignMember = (projectId: string, memberId: string): void =>
  updateProject(projectId, (p) => ({ assignedMembers: [...new Set([...p.assignedMembers, memberId])] }));

const without = <T,>(record: Record<string, T> | undefined, key: string): Record<string, T> => {
  const { [key]: _removed, ...rest } = record ?? {};
  return rest;
};

/** 外すときは、リーダー・連絡係・個別時間・略号も一緒に片付ける */
export const withoutMember = (p: Project, memberId: string): Partial<Project> => ({
  assignedMembers: p.assignedMembers.filter((id) => id !== memberId),
  leadMemberId: p.leadMemberId === memberId ? undefined : p.leadMemberId,
  contactMemberId: p.contactMemberId === memberId ? undefined : p.contactMemberId,
  memberTimes: without(p.memberTimes, memberId),
  memberRoleCodes: without(p.memberRoleCodes, memberId),
});

export const unassignMember = (projectId: string, memberId: string): void =>
  updateProject(projectId, (p) => withoutMember(p, memberId));

export const swapMember = (projectId: string, outId: string, inId: string): void =>
  updateProject(projectId, (p) => {
    const next = withoutMember(p, outId);
    return { ...next, assignedMembers: [...(next.assignedMembers ?? []), inId] };
  });

// ---- マスタ -----------------------------------------------------------------

export const saveMember = (member: Member): void => {
  if (isReadOnly()) return;
  useStore.setState((s) => ({ members: upsert(s.members, { ...member, updatedAt: now() }) }));
  pushLatest('members', '/api/members', member.id);
};

export const savePartner = (partner: ExternalPartner): void => {
  if (isReadOnly()) return;
  useStore.setState((s) => ({ externalPartners: upsert(s.externalPartners, { ...partner, updatedAt: now() }) }));
  pushLatest('externalPartners', '/api/external-partners', partner.id);
};

export const createPartner = (name: string): ExternalPartner => {
  const partner: ExternalPartner = {
    id: newId('partner'), name, isActive: true, createdAt: now(), updatedAt: now(),
  };
  savePartner(partner);
  return partner;
};

export const saveVehicle = (vehicle: Vehicle): void => {
  if (isReadOnly()) return;
  useStore.setState((s) => ({ vehicles: upsert(s.vehicles, { ...vehicle, updatedAt: now() }) }));
  pushLatest('vehicles', '/api/vehicles', vehicle.id);
};

export const createLabel = (name: string, color: string): Label | null => {
  if (isReadOnly()) return null;
  const label: Label = { id: newId('label'), name, color, createdAt: now() };
  useStore.setState((s) => ({ labels: [...s.labels, label] }));
  push(`labels:${label.id}`, () => api.post('/api/labels', { id: label.id, name, color }));
  return label;
};

// ---- 予定・勤怠 -------------------------------------------------------------

export const saveEvent = (event: CalendarEvent): void => {
  if (isReadOnly()) return;
  const createdBy = get().calendarEvents.find((e) => e.id === event.id)?.createdBy ?? event.createdBy ?? get().user?.id;
  useStore.setState((s) => ({ calendarEvents: upsert(s.calendarEvents, { ...event, createdBy, updatedAt: now() }) }));
  push(`events:${event.id}`, () => api.put(`/api/calendar-events/${event.id}`, event));
};

export const deleteEvent = (id: string): void => {
  if (isReadOnly()) return;
  useStore.setState((s) => ({ calendarEvents: s.calendarEvents.filter((e) => e.id !== id) }));
  push(`events:${id}`, () => api.delete(`/api/calendar-events/${id}`));
};

// ---- チェックリスト・コメント（案件を開いたときに読み込む） -----------------

export const loadProjectExtras = async (projectId: string): Promise<void> => {
  if (get().mode !== 'db') return;
  const [items, comments] = await Promise.all([
    api.get<ChecklistItem[]>(`/api/projects/${projectId}/checklist`),
    api.get<Comment[]>(`/api/projects/${projectId}/comments`),
  ]);
  useStore.setState((s) => ({
    checklists: { ...s.checklists, [projectId]: items },
    comments: { ...s.comments, [projectId]: comments },
  }));
};

const setChecklist = (projectId: string, change: (items: ChecklistItem[]) => ChecklistItem[]): void =>
  useStore.setState((s) => ({
    checklists: { ...s.checklists, [projectId]: change(s.checklists[projectId] ?? []) },
  }));

export const addChecklistItem = (projectId: string, content: string): void => {
  if (isReadOnly()) return;
  const items = get().checklists[projectId] ?? [];
  const sortOrder = items.reduce((max, i) => Math.max(max, i.sortOrder + 1), 0);
  const item: ChecklistItem = {
    id: newId('check'), projectId, content, isDone: false, sortOrder, createdAt: now(), updatedAt: now(),
  };
  setChecklist(projectId, (list) => [...list, item]);
  push(`checklist-add:${item.id}`, () =>
    api.post(`/api/projects/${projectId}/checklist`, { id: item.id, content, sortOrder })
  );
};

export const toggleChecklistItem = (item: ChecklistItem): void => {
  if (isReadOnly()) return;
  const isDone = !item.isDone;
  setChecklist(item.projectId, (list) => list.map((i) => (i.id === item.id ? { ...i, isDone } : i)));
  push(`checklist:${item.id}`, () => api.put(`/api/checklist/${item.id}`, { isDone }));
};

export const deleteChecklistItem = (item: ChecklistItem): void => {
  if (isReadOnly()) return;
  setChecklist(item.projectId, (list) => list.filter((i) => i.id !== item.id));
  push(`checklist:${item.id}`, () => api.delete(`/api/checklist/${item.id}`));
};

export const addComment = (projectId: string, typedName: string, body: string): void => {
  if (isReadOnly()) return;
  const { user } = get();
  const authorName = user?.name ?? typedName; // ログイン中は本人の名前を使う
  const comment: Comment = {
    id: newId('comment'), projectId, authorId: user?.id, authorName: authorName || null, body, createdAt: now(),
  };
  useStore.setState((s) => ({
    comments: { ...s.comments, [projectId]: [comment, ...(s.comments[projectId] ?? [])] },
  }));
  push(`comment-add:${comment.id}`, () =>
    api.post(`/api/projects/${projectId}/comments`, { id: comment.id, body })
  );
};

export const deleteComment = (comment: Comment): void => {
  if (isReadOnly()) return;
  useStore.setState((s) => ({
    comments: {
      ...s.comments,
      [comment.projectId]: (s.comments[comment.projectId] ?? []).filter((c) => c.id !== comment.id),
    },
  }));
  push(`comment:${comment.id}`, () => api.delete(`/api/comments/${comment.id}`));
};

// ---- バックアップ（この端末に保存しているときだけ） -------------------------

export const replaceAllData = (data: AppData): void => {
  if (get().mode === 'local') useStore.setState(data);
};

export const resetToSample = (): void => replaceAllData(sampleData());

// ---- 権限 -------------------------------------------------------------------
// ここは画面の出し分け用。実際の制限はサーバー（worker/src/lib/scope.ts ほか）で行う

export const useUser = (): SessionUser | null => useStore((s) => s.user);

/** 全体を見て編集できる人か（端末内だけで使うときは制限しない） */
export const useIsAdmin = (): boolean => useStore((s) => (s.user ? s.user.role === 'admin' : s.mode === 'local'));

// ---- 画面用のセレクタ -------------------------------------------------------

export const useActiveProjects = (): Project[] => {
  const projects = useStore((s) => s.projects);
  return useMemo(() => projects.filter((p) => p.isActive), [projects]);
};

export const useActiveMembers = (): Member[] => {
  const members = useStore((s) => s.members);
  return useMemo(() => members.filter((m) => m.isActive), [members]);
};

export const useConflicts = () => {
  const projects = useActiveProjects();
  const members = useActiveMembers();
  const events = useStore((s) => s.calendarEvents);
  return useMemo(() => findConflicts(projects, members, events), [projects, members, events]);
};

export const useChecklistSummary = (project: Project): { total: number; done: number } => {
  const items = useStore((s) => s.checklists[project.id]);
  if (items) return { total: items.length, done: items.filter((i) => i.isDone).length };
  return project.checklistSummary ?? { total: 0, done: 0 };
};
