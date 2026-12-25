import type { Db } from './db/client';

export interface Env {
  DB: D1Database;
  ATTACHMENTS: R2Bucket;
  SETUP_CODE?: string;
}

export type Role = 'admin' | 'worker';

export interface AuthUser {
  id: string;
  role: Role;
  name: string;
  memberId: string | null;
  sessionId: string;
}

export interface AppEnv {
  Bindings: Env;
  Variables: { db: Db; user: AuthUser };
}
