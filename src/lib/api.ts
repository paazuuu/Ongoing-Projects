export const API_BASE_URL: string = import.meta.env.VITE_API_BASE_URL ?? '';

interface ApiEnvelope<T> {
  success: boolean;
  data: T | null;
  error: string | null;
}

const request = async <T>(path: string, init?: RequestInit): Promise<T> => {
  const response = await fetch(`${API_BASE_URL}${path}`, init);
  const isJson = (response.headers.get('content-type') ?? '').includes('application/json');
  if (!isJson) throw new Error(`APIの応答が不正です (${response.status})`);
  const envelope = (await response.json()) as ApiEnvelope<T>;
  if (!response.ok || !envelope.success) {
    throw new Error(envelope.error ?? `APIエラー (${response.status})`);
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
