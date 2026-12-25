import { Hono } from 'hono';
import { z } from 'zod';
import { eq } from 'drizzle-orm';
import type { AppEnv } from '../bindings';
import { labels } from '../db/schema';
import { requireAdmin } from '../lib/auth';
import { ok, fail } from '../lib/response';

export const labelRoutes = new Hono<AppEnv>();

const serializeLabel = (row: typeof labels.$inferSelect) => ({
  id: row.id,
  name: row.name,
  color: row.color,
  createdAt: new Date(row.createdAt).toISOString(),
});

const labelInputSchema = z.object({
  name: z.string().min(1),
  color: z.string().min(1),
});

labelRoutes.get('/', async (c) => {
  const db = c.get('db');
  const rows = await db.select().from(labels).all();
  return c.json(ok(rows.map(serializeLabel)));
});

labelRoutes.post('/', requireAdmin, async (c) => {
  const body = await c.req.json();
  const parsed = labelInputSchema.extend({ id: z.string().min(1).optional() }).safeParse(body);
  if (!parsed.success) {
    return c.json(fail(parsed.error.message), 400);
  }
  const db = c.get('db');
  const [row] = await db.insert(labels).values(parsed.data).returning();
  return c.json(ok(serializeLabel(row)), 201);
});

labelRoutes.put('/:id', requireAdmin, async (c) => {
  const body = await c.req.json();
  const parsed = labelInputSchema.partial().safeParse(body);
  if (!parsed.success) {
    return c.json(fail(parsed.error.message), 400);
  }
  const db = c.get('db');
  const [row] = await db
    .update(labels)
    .set(parsed.data)
    .where(eq(labels.id, c.req.param('id')))
    .returning();
  if (!row) return c.json(fail('Label not found'), 404);
  return c.json(ok(serializeLabel(row)));
});

labelRoutes.delete('/:id', requireAdmin, async (c) => {
  const db = c.get('db');
  await db.delete(labels).where(eq(labels.id, c.req.param('id')));
  return c.json(ok(null));
});
