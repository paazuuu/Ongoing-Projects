import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../bindings';
import { externalPartners, projectExternalPartnerAssignments } from '../db/schema';
import { requireAdmin } from '../lib/auth';
import { visibleProjectIds } from '../lib/scope';
import { ok, fail } from '../lib/response';
import { serializeExternalPartner } from '../lib/serialize';

export const externalPartnerRoutes = new Hono<AppEnv>();

const partnerInputSchema = z.object({
  id: z.string().min(1).optional(),
  name: z.string().min(1),
  isActive: z.boolean().default(true),
});

externalPartnerRoutes.get('/', async (c) => {
  const db = c.get('db');
  let rows = await db.select().from(externalPartners).all();
  const projectIds = await visibleProjectIds(db, c.get('user'));
  if (projectIds) {
    const links = await db.select().from(projectExternalPartnerAssignments).all();
    const visible = new Set(links.filter((l) => projectIds.has(l.projectId)).map((l) => l.partnerId));
    rows = rows.filter((r) => visible.has(r.id));
  }
  return c.json(ok(rows.map(serializeExternalPartner)));
});

externalPartnerRoutes.put('/', requireAdmin, async (c) => {
  const body = await c.req.json();
  const parsed = partnerInputSchema.safeParse(body);
  if (!parsed.success) {
    return c.json(fail(parsed.error.message), 400);
  }
  const input = parsed.data;
  const db = c.get('db');
  const now = new Date();

  const values = {
    name: input.name,
    isActive: input.isActive,
    updatedAt: now,
  };

  const [row] = input.id
    ? await db
        .insert(externalPartners)
        .values({ id: input.id, ...values, createdAt: now })
        .onConflictDoUpdate({ target: externalPartners.id, set: values })
        .returning()
    : await db.insert(externalPartners).values({ ...values, createdAt: now }).returning();

  return c.json(ok(serializeExternalPartner(row)));
});
