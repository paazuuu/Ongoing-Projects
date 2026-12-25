import type { Context, MiddlewareHandler } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { and, eq, gt } from 'drizzle-orm';
import type { AppEnv, AuthUser } from '../bindings';
import type { Db } from '../db/client';
import { members, sessions, users } from '../db/schema';
import { randomToken, sha256 } from './crypto';
import { fail } from './response';

// __Host- を付けると、Secure・同一ホスト限定をブラウザが強制する
const COOKIE = '__Host-session';
const DAY = 86_400_000;
const SESSION_DAYS = 90; // 90日使わなければ自動でログアウト

const cookieOptions = { path: '/', secure: true, httpOnly: true, sameSite: 'Lax' } as const;

const setSessionCookie = (c: Context<AppEnv>, token: string): void =>
  setCookie(c, COOKIE, token, { ...cookieOptions, maxAge: (SESSION_DAYS * DAY) / 1000 });

export const startSession = async (c: Context<AppEnv>, db: Db, userId: string): Promise<void> => {
  const token = randomToken();
  const now = new Date();
  await db.insert(sessions).values({
    tokenHash: await sha256(token),
    userId,
    device: (c.req.header('user-agent') ?? '').slice(0, 200),
    createdAt: now,
    lastSeenAt: now,
    expiresAt: new Date(now.getTime() + SESSION_DAYS * DAY),
  });
  setSessionCookie(c, token);
};

export const clearSessionCookie = (c: Context<AppEnv>): void => {
  deleteCookie(c, COOKIE, cookieOptions);
};

export const currentUser = async (c: Context<AppEnv>, db: Db): Promise<AuthUser | null> => {
  const token = getCookie(c, COOKIE);
  if (!token) return null;
  const now = new Date();
  const [row] = await db
    .select({
      sessionId: sessions.id,
      lastSeenAt: sessions.lastSeenAt,
      id: users.id,
      role: users.role,
      name: users.name,
      memberId: users.memberId,
      memberName: members.name,
      memberActive: members.isActive,
    })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .leftJoin(members, eq(members.id, users.memberId))
    .where(and(eq(sessions.tokenHash, await sha256(token)), gt(sessions.expiresAt, now)));
  if (!row) return null;
  // 退職などで作業員マスタから外した人は、その時点で見られなくする
  if (row.memberId && !row.memberActive) return null;

  if (now.getTime() - row.lastSeenAt.getTime() > DAY) {
    await db
      .update(sessions)
      .set({ lastSeenAt: now, expiresAt: new Date(now.getTime() + SESSION_DAYS * DAY) })
      .where(eq(sessions.id, row.sessionId));
    setSessionCookie(c, token);
  }
  return { id: row.id, role: row.role, name: row.memberName ?? row.name, memberId: row.memberId, sessionId: row.sessionId };
};

/** 外部サイトのページから、ログイン中の人になりすまして操作されるのを防ぐ */
export const sameOriginOnly: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (!['GET', 'HEAD'].includes(c.req.method)) {
    const site = c.req.header('sec-fetch-site');
    const origin = c.req.header('origin');
    const isSame = site ? site === 'same-origin' : !origin || origin.replace(/^https?:\/\//, '') === c.req.header('host');
    if (!isSame) return c.json(fail('この操作は許可されていません'), 403);
  }
  await next();
};

export const requireUser: MiddlewareHandler<AppEnv> = async (c, next) => {
  const user = await currentUser(c, c.get('db'));
  if (!user) {
    clearSessionCookie(c);
    return c.json(fail('ログインしてください'), 401);
  }
  c.set('user', user);
  await next();
};

export const requireAdmin: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (c.get('user').role !== 'admin') return c.json(fail('管理者だけができる操作です'), 403);
  await next();
};
