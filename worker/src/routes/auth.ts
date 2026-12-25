import { Hono } from 'hono';
import { z } from 'zod';
import { and, eq, gt } from 'drizzle-orm';
import type { AppEnv } from '../bindings';
import { invites, sessions, users } from '../db/schema';
import { clearSessionCookie, currentUser, startSession } from '../lib/auth';
import { normalizeCode, safeEqual, sha256 } from '../lib/crypto';
import { createInvite } from '../lib/invites';
import { ok, fail } from '../lib/response';

export const authRoutes = new Hono<AppEnv>();

const MIN_SETUP_CODE = 20;

const publicUser = (u: { id: string; name: string; role: string; memberId: string | null }) => ({
  id: u.id, name: u.name, role: u.role, memberId: u.memberId,
});

const hasAdmin = async (db: AppEnv['Variables']['db']): Promise<boolean> =>
  (await db.select({ id: users.id }).from(users).where(eq(users.role, 'admin')).limit(1)).length > 0;

authRoutes.get('/me', async (c) => {
  const user = await currentUser(c, c.get('db'));
  if (user) return c.json(ok({ user: publicUser(user), needsSetup: false }));
  return c.json(ok({ user: null, needsSetup: !(await hasAdmin(c.get('db'))) }));
});

// 最初の管理者を作る。管理者が1人でもいれば使えない
authRoutes.post('/setup', async (c) => {
  const parsed = z.object({ code: z.string(), name: z.string().trim().min(1).max(50) }).safeParse(await c.req.json());
  if (!parsed.success) return c.json(fail('名前と初期設定コードを入力してください'), 400);
  const expected = c.env.SETUP_CODE ?? '';
  if (expected.length < MIN_SETUP_CODE) return c.json(fail('サーバーに初期設定コードが登録されていません'), 503);
  const db = c.get('db');
  if ((await hasAdmin(db)) || !(await safeEqual(parsed.data.code.trim(), expected))) {
    return c.json(fail('初期設定コードが違うか、すでに設定済みです'), 403);
  }
  const [user] = await db.insert(users).values({ name: parsed.data.name, role: 'admin' }).returning();
  await startSession(c, db, user.id);
  return c.json(ok({ user: publicUser(user) }), 201);
});

authRoutes.post('/join', async (c) => {
  const parsed = z.object({ code: z.string().max(100) }).safeParse(await c.req.json());
  const invalid = () => c.json(fail('このコードは使えません。期限切れか、すでに使われています'), 403);
  if (!parsed.success) return invalid();
  const db = c.get('db');
  // 削除できた1回だけを有効とみなすので、同時に開かれても2人は入れない
  const [invite] = await db
    .delete(invites)
    .where(and(eq(invites.codeHash, await sha256(normalizeCode(parsed.data.code))), gt(invites.expiresAt, new Date())))
    .returning();
  if (!invite) return invalid();
  await startSession(c, db, invite.userId);
  return c.json(ok(null), 201);
});

authRoutes.post('/logout', async (c) => {
  const db = c.get('db');
  const user = await currentUser(c, db);
  if (user) await db.delete(sessions).where(eq(sessions.id, user.sessionId));
  clearSessionCookie(c);
  return c.json(ok(null));
});

// 自分の別の端末（PCとスマホなど）で使うためのコード
authRoutes.post('/device-code', async (c) => {
  const db = c.get('db');
  const user = await currentUser(c, db);
  if (!user) return c.json(fail('ログインしてください'), 401);
  return c.json(ok(await createInvite(db, user.id, 15)), 201);
});
