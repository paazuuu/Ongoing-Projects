import { Attachment, AttachmentVisibility } from '../types';
import { api } from '../lib/api';
import { newId } from '../lib/id';
import { useStore } from './useStore';

export const MAX_FILE_MB = 25;

// ---- サーバーがないとき: この端末の IndexedDB に置く ------------------------

type Stored = Attachment & { blob: Blob };
const STORE = 'files';

const openDb = (): Promise<IDBDatabase> =>
  new Promise((resolve, reject) => {
    const req = indexedDB.open('koji-files', 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id' }).createIndex('projectId', 'projectId');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });

const run = async <T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> => {
  const db = await openDb();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = work(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
};

const isLocal = (): boolean => useStore.getState().mode === 'local';

// ---- 画面から使う操作 -------------------------------------------------------

export const listAttachments = async (projectId: string): Promise<Attachment[]> => {
  if (!isLocal()) return api.get<Attachment[]>(`/api/attachments?projectId=${encodeURIComponent(projectId)}`);
  const rows = await run<Stored[]>('readonly', (s) => s.index('projectId').getAll(projectId));
  return rows.map(({ blob: _blob, ...rest }) => rest).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
};

export const uploadAttachment = async (projectId: string, file: File, visibility: AttachmentVisibility): Promise<Attachment> => {
  if (file.size === 0) throw new Error('中身が空のファイルです');
  if (file.size > MAX_FILE_MB * 1024 * 1024) throw new Error(`${MAX_FILE_MB}MBまでのファイルを選んでください`);
  if (!isLocal()) {
    const form = new FormData();
    form.set('file', file);
    form.set('projectId', projectId);
    form.set('visibility', visibility);
    return api.upload<Attachment>('/api/attachments', form);
  }
  const attachment: Attachment = {
    id: newId('file'), projectId, fileName: file.name, mimeType: file.type || 'application/octet-stream', size: file.size,
    visibility, uploadedBy: null, uploadedByName: '', createdAt: new Date().toISOString(),
  };
  await run('readwrite', (s) => s.put({ ...attachment, blob: file } satisfies Stored));
  return attachment;
};

export const changeVisibility = async (attachment: Attachment, visibility: AttachmentVisibility): Promise<Attachment> => {
  if (!isLocal()) return api.put<Attachment>(`/api/attachments/${attachment.id}`, { visibility });
  const stored = await run<Stored>('readonly', (s) => s.get(attachment.id));
  await run('readwrite', (s) => s.put({ ...stored, visibility }));
  return { ...attachment, visibility };
};

export const deleteAttachment = async (id: string): Promise<void> => {
  if (isLocal()) await run('readwrite', (s) => s.delete(id));
  else await api.delete(`/api/attachments/${id}`);
};

/** 開くためのURL。local のときは使い終わったら URL.revokeObjectURL で解放する */
export const attachmentUrl = async (attachment: Attachment): Promise<string> => {
  if (!isLocal()) return `/api/attachments/${attachment.id}/file`;
  const { blob } = await run<Stored>('readonly', (s) => s.get(attachment.id));
  return URL.createObjectURL(blob);
};
