import { eq } from 'drizzle-orm';
import type { Db } from '../db/client';
import { invites } from '../db/schema';
import { randomCode, sha256 } from './crypto';

/** 新しく発行すると、その人の古いコードは使えなくなる */
export const createInvite = async (db: Db, userId: string, minutes: number): Promise<{ code: string; expiresAt: string }> => {
  const code = randomCode();
  const expiresAt = new Date(Date.now() + minutes * 60_000);
  const codeHash = await sha256(code);
  await db.batch([
    db.delete(invites).where(eq(invites.userId, userId)),
    db.insert(invites).values({ codeHash, userId, expiresAt }),
  ]);
  return { code, expiresAt: expiresAt.toISOString() };
};
