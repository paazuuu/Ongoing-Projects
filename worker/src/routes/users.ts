import { Hono } from 'hono';
import { z } from 'zod';
import { and, eq, gt, ne } from 'drizzle-orm';
import type { AppEnv } from '../bindings';
import { invites, members, sessions, users } from '../db/schema';
import { requireAdmin } from '../lib/auth';
import { createInvite } from '../lib/invites';
import { ok, fail } from '../lib/response';

const INVITE_MINUTES = 3 * 24 * 60;

export const userRoutes = new Hono<AppEnv>();
userRoutes.use('*', requireAdmin);

userRoutes.get('/', async (c) => {
  const db = c.get('db');
  const now = new Date();
  const [userRows, sessionRows, inviteRows] = await Promise.all([
    db.select().from(users).all(),
    db.select().from(sessions).where(gt(sessions.expiresAt, now)).all(),
    db.select().from(invites).where(gt(invites.expiresAt, now)).all(),
  ]);
  return c.json(
    ok(
      userRows.map((u) => {
        const mine = sessionRows.filter((s) => s.userId === u.id);
        const lastSeen = Math.max(0, ...mine.map((s) => s.lastSeenAt.getTime()));
        return {
          id: u.id,
          memberId: u.memberId,
          name: u.name,
          role: u.role,
          deviceCount: mine.length,
          lastSeenAt: lastSeen ? new Date(lastSeen).toISOString() : null,
          inviteExpiresAt: inviteRows.find((i) => i.userId === u.id)?.expiresAt.toISOString() ?? null,
        };
      })
    )
  );
});

const inviteSchema = z.union([
  z.object({ memberId: z.string().min(1) }),
  z.object({ userId: z.string().min(1) }),
  z.object({ name: z.string().trim().min(1).max(50) }), // 作業員ではない管理者（事務の人など）
]);

userRoutes.post('/invite', async (c) => {
  const parsed = inviteSchema.safeParse(await c.req.json());
  if (!parsed.success) return c.json(fail('招待する人を指定してください'), 400);
  const db = c.get('db');
  const input = parsed.data;
  let userId: string | undefined;

  if ('memberId' in input) {
    const [member] = await db.select().from(members).where(and(eq(members.id, input.memberId), eq(members.isActive, true)));
    if (!member) return c.json(fail('作業員が見つかりません'), 404);
    await db.insert(users).values({ memberId: member.id, name: member.name, role: 'worker' }).onConflictDoNothing();
    const [user] = await db.select().from(users).where(eq(users.memberId, member.id));
    userId = user?.id;
  } else if ('userId' in input) {
    const [user] = await db.select().from(users).where(eq(users.id, input.userId));
    userId = user?.id;
  } else {
    const [user] = await db.insert(users).values({ name: input.name, role: 'admin' }).returning();
    userId = user.id;
  }
  if (!userId) return c.json(fail('利用者が見つかりません'), 404);
  return c.json(ok(await createInvite(db, userId, INVITE_MINUTES)), 201);
});

userRoutes.put('/:id/role', async (c) => {
  const parsed = z.object({ role: z.enum(['admin', 'worker']) }).safeParse(await c.req.json());
  if (!parsed.success) return c.json(fail('権限を指定してください'), 400);
  const db = c.get('db');
  const id = c.req.param('id');
  // 自分を外せないようにしておけば、管理者が0人になることはない
  if (id === c.get('user').id) return c.json(fail('自分の権限は変えられません'), 400);
  const [target] = await db.select().from(users).where(eq(users.id, id));
  if (!target) return c.json(fail('利用者が見つかりません'), 404);
  if (parsed.data.role === 'worker' && !target.memberId) return c.json(fail('作業員として登録されていない人です'), 400);
  await db.update(users).set({ role: parsed.data.role }).where(eq(users.id, id));
  return c.json(ok(null));
});

/** スマホをなくしたときなどに、その人のすべての端末からログアウトさせる */
userRoutes.post('/:id/signout', async (c) => {
  const db = c.get('db');
  const { id: me, sessionId } = c.get('user');
  const id = c.req.param('id');
  await db.batch([
    db.delete(sessions).where(id === me ? and(eq(sessions.userId, id), ne(sessions.id, sessionId)) : eq(sessions.userId, id)),
    db.delete(invites).where(eq(invites.userId, id)),
  ]);
  return c.json(ok(null));
});

userRoutes.delete('/:id', async (c) => {
  const id = c.req.param('id');
  if (id === c.get('user').id) return c.json(fail('自分の利用は止められません'), 400);
  const db = c.get('db');
  await db.batch([
    db.delete(sessions).where(eq(sessions.userId, id)),
    db.delete(invites).where(eq(invites.userId, id)),
    db.delete(users).where(eq(users.id, id)),
  ]);
  return c.json(ok(null));
});
