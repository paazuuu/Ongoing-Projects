import { Hono } from 'hono';
import { z } from 'zod';
import { asc, eq } from 'drizzle-orm';
import type { AppEnv } from '../bindings';
import { checklistItems } from '../db/schema';
import { requireAdmin } from '../lib/auth';
import { canSeeProject } from '../lib/scope';
import { ok, fail } from '../lib/response';

export const checklistRoutes = new Hono<AppEnv>();

const serializeChecklistItem = (row: typeof checklistItems.$inferSelect) => ({
  id: row.id,
  projectId: row.projectId,
  content: row.content,
  isDone: row.isDone,
  sortOrder: row.sortOrder,
  createdAt: new Date(row.createdAt).toISOString(),
  updatedAt: new Date(row.updatedAt).toISOString(),
});

const createSchema = z.object({
  id: z.string().min(1).optional(),
  content: z.string().min(1),
  sortOrder: z.number().int().default(0),
});

const updateSchema = z.object({
  content: z.string().min(1).optional(),
  isDone: z.boolean().optional(),
  sortOrder: z.number().int().optional(),
});

checklistRoutes.get('/projects/:projectId/checklist', async (c) => {
  const db = c.get('db');
  if (!(await canSeeProject(db, c.get('user'), c.req.param('projectId')))) return c.json(fail('見つかりません'), 404);
  const rows = await db
    .select()
    .from(checklistItems)
    .where(eq(checklistItems.projectId, c.req.param('projectId')))
    .orderBy(asc(checklistItems.sortOrder), asc(checklistItems.createdAt))
    .all();
  return c.json(ok(rows.map(serializeChecklistItem)));
});

checklistRoutes.post('/projects/:projectId/checklist', requireAdmin, async (c) => {
  const body = await c.req.json();
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return c.json(fail(parsed.error.message), 400);
  }
  const db = c.get('db');
  const [row] = await db
    .insert(checklistItems)
    .values({ projectId: c.req.param('projectId'), ...parsed.data })
    .returning();
  return c.json(ok(serializeChecklistItem(row)), 201);
});

checklistRoutes.put('/checklist/:id', async (c) => {
  const body = await c.req.json();
  const parsed = updateSchema.safeParse(body);
  if (!parsed.success) {
    return c.json(fail(parsed.error.message), 400);
  }
  const db = c.get('db');
  const user = c.get('user');
  const [item] = await db.select().from(checklistItems).where(eq(checklistItems.id, c.req.param('id')));
  if (!item || !(await canSeeProject(db, user, item.projectId))) return c.json(fail('見つかりません'), 404);
  // 作業員は、できた・できていないの印だけを変えられる
  const change = user.role === 'admin' ? parsed.data : { isDone: parsed.data.isDone };
  const [row] = await db
    .update(checklistItems)
    .set({ ...change, updatedAt: new Date() })
    .where(eq(checklistItems.id, c.req.param('id')))
    .returning();
  if (!row) return c.json(fail('見つかりません'), 404);
  return c.json(ok(serializeChecklistItem(row)));
});

checklistRoutes.delete('/checklist/:id', requireAdmin, async (c) => {
  const db = c.get('db');
  await db.delete(checklistItems).where(eq(checklistItems.id, c.req.param('id')));
  return c.json(ok(null));
});
