import { Hono } from 'hono';
import { z } from 'zod';
import { eq, desc } from 'drizzle-orm';
import type { AppEnv } from '../bindings';
import { comments } from '../db/schema';
import { canSeeProject } from '../lib/scope';
import { ok, fail } from '../lib/response';

export const commentRoutes = new Hono<AppEnv>();

const serializeComment = (row: typeof comments.$inferSelect) => ({
  id: row.id,
  projectId: row.projectId,
  authorId: row.authorId,
  authorName: row.authorName,
  body: row.body,
  createdAt: new Date(row.createdAt).toISOString(),
});

const createSchema = z.object({
  id: z.string().min(1).optional(),
  body: z.string().min(1).max(5000),
});

commentRoutes.get('/projects/:projectId/comments', async (c) => {
  const db = c.get('db');
  if (!(await canSeeProject(db, c.get('user'), c.req.param('projectId')))) return c.json(fail('見つかりません'), 404);
  const rows = await db
    .select()
    .from(comments)
    .where(eq(comments.projectId, c.req.param('projectId')))
    .orderBy(desc(comments.createdAt))
    .all();
  return c.json(ok(rows.map(serializeComment)));
});

commentRoutes.post('/projects/:projectId/comments', async (c) => {
  const body = await c.req.json();
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return c.json(fail(parsed.error.message), 400);
  }
  const db = c.get('db');
  const user = c.get('user');
  if (!(await canSeeProject(db, user, c.req.param('projectId')))) return c.json(fail('見つかりません'), 404);
  const [row] = await db
    .insert(comments)
    .values({
      id: parsed.data.id,
      projectId: c.req.param('projectId'),
      // 名前はログイン情報から入れる（他人になりすませないように）
      authorId: user.id,
      authorName: user.name,
      body: parsed.data.body,
    })
    .returning();
  return c.json(ok(serializeComment(row)), 201);
});

commentRoutes.delete('/comments/:id', async (c) => {
  const db = c.get('db');
  const user = c.get('user');
  const [comment] = await db.select().from(comments).where(eq(comments.id, c.req.param('id')));
  if (!comment) return c.json(ok(null));
  if (user.role !== 'admin' && comment.authorId !== user.id) return c.json(fail('自分のコメントだけ削除できます'), 403);
  await db.delete(comments).where(eq(comments.id, comment.id));
  return c.json(ok(null));
});
