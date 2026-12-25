import { Hono } from 'hono';
import { z } from 'zod';
import { eq } from 'drizzle-orm';
import type { AppEnv, AuthUser } from '../bindings';
import type { Db } from '../db/client';
import { calendarEvents, calendarEventMembers } from '../db/schema';
import { ok, fail } from '../lib/response';
import { serializeCalendarEvent } from '../lib/serialize';

export const calendarEventRoutes = new Hono<AppEnv>();

const eventInputSchema = z.object({
  id: z.string().min(1).optional(),
  title: z.string().min(1),
  date: z.string().min(1),
  isAllDay: z.boolean().default(true),
  startTime: z.string().optional().nullable(),
  endTime: z.string().optional().nullable(),
  color: z.string().min(1).default('#3b82f6'),
  memo: z.string().default(''),
  memberIds: z.array(z.string().min(1)).default([]),
  eventType: z.string().optional().nullable(),
});

type EventInput = z.infer<typeof eventInputSchema>;

/**
 * 作業員が書けるのは、自分だけを対象にした、自分で入れた予定（休みの希望など）。
 * 全員向けや他人の予定、管理者が入れた勤怠は変えられない。
 */
const canWrite = async (db: Db, user: AuthUser, id: string, memberIds: string[] | null): Promise<boolean> => {
  if (user.role === 'admin') return true;
  if (memberIds && !(memberIds.length === 1 && memberIds[0] === user.memberId)) return false;
  const [existing] = await db.select().from(calendarEvents).where(eq(calendarEvents.id, id));
  if (!existing) return memberIds !== null;
  const targets = await db.select().from(calendarEventMembers).where(eq(calendarEventMembers.eventId, id));
  return existing.createdBy === user.id && targets.every((t) => t.memberId === user.memberId);
};

const loadMemberMap = async (db: Db): Promise<Map<string, string[]>> => {
  const rows = await db.select().from(calendarEventMembers).all();
  const map = new Map<string, string[]>();
  for (const row of rows) {
    const arr = map.get(row.eventId);
    if (arr) arr.push(row.memberId);
    else map.set(row.eventId, [row.memberId]);
  }
  return map;
};

const writeEvent = async (db: Db, id: string, input: EventInput, userId: string) => {
  const now = new Date();
  const values = {
    title: input.title,
    date: input.date,
    isAllDay: input.isAllDay,
    startTime: input.isAllDay ? null : input.startTime ?? null,
    endTime: input.isAllDay ? null : input.endTime ?? null,
    color: input.color,
    memo: input.memo,
    eventType: input.eventType ?? null,
    updatedAt: now,
  };

  await db
    .insert(calendarEvents)
    .values({ id, ...values, createdBy: userId, createdAt: now })
    .onConflictDoUpdate({ target: calendarEvents.id, set: values });

  await db.batch([
    db.delete(calendarEventMembers).where(eq(calendarEventMembers.eventId, id)),
    ...(input.memberIds.length
      ? [
          db
            .insert(calendarEventMembers)
            .values(input.memberIds.map((memberId) => ({ eventId: id, memberId }))),
        ]
      : []),
  ]);

  const [row] = await db.select().from(calendarEvents).where(eq(calendarEvents.id, id));
  return serializeCalendarEvent(row, input.memberIds);
};

calendarEventRoutes.get('/', async (c) => {
  const db = c.get('db');
  const rows = await db.select().from(calendarEvents).all();
  const memberMap = await loadMemberMap(db);
  const user = c.get('user');
  const all = rows.map((row) => serializeCalendarEvent(row, memberMap.get(row.id) ?? []));
  if (user.role === 'admin') return c.json(ok(all));
  // 自分の予定と全員向けだけ。一緒に対象になっている他の人の名前は伏せる
  return c.json(
    ok(
      all
        .filter((e) => e.memberIds.length === 0 || (user.memberId && e.memberIds.includes(user.memberId)))
        .map((e) => ({ ...e, memberIds: e.memberIds.length === 0 ? [] : [user.memberId as string] }))
    )
  );
});

calendarEventRoutes.post('/', async (c) => {
  const body = await c.req.json();
  const parsed = eventInputSchema.safeParse(body);
  if (!parsed.success) {
    return c.json(fail(parsed.error.message), 400);
  }
  const db = c.get('db');
  const id = parsed.data.id ?? crypto.randomUUID();
  if (!(await canWrite(db, c.get('user'), id, parsed.data.memberIds))) return c.json(fail('この予定は変更できません'), 403);
  return c.json(ok(await writeEvent(db, id, parsed.data, c.get('user').id)), 201);
});

calendarEventRoutes.put('/:id', async (c) => {
  const body = await c.req.json();
  const parsed = eventInputSchema.safeParse(body);
  if (!parsed.success) {
    return c.json(fail(parsed.error.message), 400);
  }
  const db = c.get('db');
  const id = c.req.param('id');
  if (!(await canWrite(db, c.get('user'), id, parsed.data.memberIds))) return c.json(fail('この予定は変更できません'), 403);
  return c.json(ok(await writeEvent(db, id, parsed.data, c.get('user').id)));
});

calendarEventRoutes.delete('/:id', async (c) => {
  const db = c.get('db');
  const id = c.req.param('id');
  if (!(await canWrite(db, c.get('user'), id, null))) return c.json(fail('この予定は削除できません'), 403);
  await db.delete(calendarEvents).where(eq(calendarEvents.id, id));
  return c.json(ok(null));
});
