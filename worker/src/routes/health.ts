import { Hono } from 'hono';
import { sql } from 'drizzle-orm';
import type { AppEnv } from '../bindings';

export const healthRoutes = new Hono<AppEnv>();

healthRoutes.get('/', async (c) => {
  const db = c.get('db');
  await db.run(sql`SELECT 1`);
  return c.json({ success: true, data: { status: 'ok' }, error: null });
});
