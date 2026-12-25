import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../bindings';
import { members, projectMemberAssignments } from '../db/schema';
import { requireAdmin } from '../lib/auth';
import { visibleProjectIds } from '../lib/scope';
import { ok, fail } from '../lib/response';
import { serializeMember } from '../lib/serialize';

export const memberRoutes = new Hono<AppEnv>();

const memberInputSchema = z.object({
  id: z.string().min(1).optional(),
  name: z.string().min(1),
  team: z.string().min(1),
  qualifications: z.array(z.string()).default([]),
  availableHours: z.object({
    start: z.string().min(1),
    end: z.string().min(1),
  }),
  availableAreas: z.array(z.string()).default([]),
  notes: z.string().default(''),
  isActive: z.boolean().default(true),
});

memberRoutes.get('/', async (c) => {
  const db = c.get('db');
  const user = c.get('user');
  const projectIds = await visibleProjectIds(db, user);
  if (projectIds === null) {
    const rows = await db.select().from(members).all();
    return c.json(ok(rows.map(serializeMember)));
  }

  // 作業員には、自分と、同じ案件に入っている人の「名前と班」だけを返す
  const assignments = await db.select().from(projectMemberAssignments).all();
  const visible = new Set(assignments.filter((a) => projectIds.has(a.projectId)).map((a) => a.memberId));
  if (user.memberId) visible.add(user.memberId);
  const rows = (await db.select().from(members).all()).filter((m) => visible.has(m.id));
  return c.json(
    ok(
      rows.map((row) => {
        const full = { ...serializeMember(row), notes: '' }; // 備考は管理者の覚え書きなので本人にも出さない
        return row.id === user.memberId
          ? full
          : { ...full, qualifications: [], availableAreas: [], availableHours: { start: '00:00', end: '23:59' } };
      })
    )
  );
});

memberRoutes.put('/', requireAdmin, async (c) => {
  const body = await c.req.json();
  const parsed = memberInputSchema.safeParse(body);
  if (!parsed.success) {
    return c.json(fail(parsed.error.message), 400);
  }
  const input = parsed.data;
  const db = c.get('db');
  const now = new Date();

  const values = {
    name: input.name,
    team: input.team,
    qualifications: input.qualifications,
    availableHoursStart: input.availableHours.start,
    availableHoursEnd: input.availableHours.end,
    availableAreas: input.availableAreas,
    notes: input.notes,
    isActive: input.isActive,
    updatedAt: now,
  };

  const [row] = input.id
    ? await db
        .insert(members)
        .values({ id: input.id, ...values, createdAt: now })
        .onConflictDoUpdate({ target: members.id, set: values })
        .returning()
    : await db.insert(members).values({ ...values, createdAt: now }).returning();

  return c.json(ok(serializeMember(row)));
});
