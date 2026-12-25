// 画面と API は同じアドレスから配信する（開発時は vite.config.ts のプロキシが中継する）。
// ログイン用の Cookie は JavaScript から読めず、ブラウザが自動で付ける。

interface ApiEnvelope<T> {
  success: boolean;
  data: T | null;
  error: string | null;
}

export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

let onSignedOut: () => void = () => {};
/** ログインが切れたとき（期限切れ・管理者が止めたとき）の処理を登録する */
export const setSignedOutHandler = (handler: () => void): void => {
  onSignedOut = handler;
};

const request = async <T>(path: string, init?: RequestInit): Promise<T> => {
  const response = await fetch(path, { credentials: 'same-origin', ...init });
  const isJson = (response.headers.get('content-type') ?? '').includes('application/json');
  if (!isJson) throw new ApiError(`APIの応答が不正です (${response.status})`, response.status);
  const envelope = (await response.json()) as ApiEnvelope<T>;
  if (response.status === 401) onSignedOut();
  if (!response.ok || !envelope.success) {
    throw new ApiError(envelope.error ?? `APIエラー (${response.status})`, response.status);
  }
  return envelope.data as T;
};

const withBody = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
  // 画面を閉じる直前の保存も届くようにする
  keepalive: true,
});

export const api = {
  get: <T>(path: string) => request<T>(path),
  post: <T>(path: string, body: unknown) => request<T>(path, withBody('POST', body)),
  put: <T>(path: string, body: unknown) => request<T>(path, withBody('PUT', body)),
  delete: (path: string) => request<null>(path, { method: 'DELETE', keepalive: true }),
  upload: <T>(path: string, form: FormData) => request<T>(path, { method: 'POST', body: form }),
};

/**
 * 本物のAPIに繋がっているか。
 * 静的ホスティングは存在しないパスにも index.html を 200 で返すので、
 * ステータスだけでなく応答の中身まで確かめる。
 */
export const isApiAvailable = async (timeoutMs = 4000): Promise<boolean> => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const data = await request<{ status?: string }>('/api/health', { signal: controller.signal });
    return data?.status === 'ok';
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
};
