import { Hono } from 'hono';
import { z } from 'zod';
import { desc, eq } from 'drizzle-orm';
import type { AppEnv, AuthUser } from '../bindings';
import type { Db } from '../db/client';
import { attachments, projects } from '../db/schema';
import { requireAdmin } from '../lib/auth';
import { canSeeProject } from '../lib/scope';
import { ok, fail } from '../lib/response';

export const MAX_FILE_BYTES = 25 * 1024 * 1024;

// ブラウザで開いてもプログラムが動かない形式だけ、画面内で表示する。
// HTML や SVG などは悪用されうるので、必ずダウンロードにする
const INLINE_TYPES = new Set(['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'application/pdf']);

type Row = typeof attachments.$inferSelect;

export const attachmentRoutes = new Hono<AppEnv>();

const serialize = (row: Row) => ({
  id: row.id,
  projectId: row.entityId,
  fileName: row.fileName,
  mimeType: row.mimeType,
  size: row.size,
  visibility: row.visibility,
  uploadedBy: row.uploadedBy,
  uploadedByName: row.uploadedByName,
  createdAt: new Date(row.createdAt).toISOString(),
});

const canSee = async (db: Db, user: AuthUser, row: Row): Promise<boolean> =>
  user.role === 'admin' ||
  (row.entityType === 'project' && row.visibility === 'members' && (await canSeeProject(db, user, row.entityId)));

/** 見られないファイルは「ない」と答え、存在することも知らせない */
const findVisible = async (db: Db, user: AuthUser, id: string): Promise<Row | null> => {
  const [row] = await db.select().from(attachments).where(eq(attachments.id, id));
  return row && (await canSee(db, user, row)) ? row : null;
};

attachmentRoutes.get('/', async (c) => {
  const db = c.get('db');
  const user = c.get('user');
  const projectId = c.req.query('projectId');
  if (!projectId) return c.json(fail('projectId を指定してください'), 400);
  if (!(await canSeeProject(db, user, projectId))) return c.json(fail('見つかりません'), 404);
  const rows = await db.select().from(attachments).where(eq(attachments.entityId, projectId)).orderBy(desc(attachments.createdAt)).all();
  return c.json(ok(rows.filter((r) => r.entityType === 'project' && (user.role === 'admin' || r.visibility === 'members')).map(serialize)));
});

attachmentRoutes.post('/', async (c) => {
  const db = c.get('db');
  const user = c.get('user');
  const form = await c.req.formData();
  const file = form.get('file') as unknown;
  const projectId = form.get('projectId');
  if (!(file instanceof File) || typeof projectId !== 'string') return c.json(fail('ファイルと案件を指定してください'), 400);
  if (!(await canSeeProject(db, user, projectId))) return c.json(fail('見つかりません'), 404);
  const [project] = await db.select({ id: projects.id }).from(projects).where(eq(projects.id, projectId));
  if (!project) return c.json(fail('見つかりません'), 404);
  if (file.size === 0) return c.json(fail('ファイルの中身が空です'), 400);
  if (file.size > MAX_FILE_BYTES) return c.json(fail('ファイルは25MBまでです'), 413);

  const id = crypto.randomUUID();
  // ファイル名はパスに使わない。名前から中身や案件を推測されないように
  const r2Key = `project/${projectId}/${id}`;
  await c.env.ATTACHMENTS.put(r2Key, file.stream());
  const [row] = await db
    .insert(attachments)
    .values({
      id,
      entityType: 'project',
      entityId: projectId,
      r2Key,
      fileName: file.name.replace(/[\u0000-\u001f\u007f/\\]/g, '_').slice(0, 200) || 'file',
      mimeType: file.type || 'application/octet-stream',
      size: file.size,
      // 作業員が上げたものは、必ず案件のメンバーに見える
      visibility: user.role === 'admin' && form.get('visibility') === 'admin' ? 'admin' : 'members',
      uploadedBy: user.id,
      uploadedByName: user.name,
    })
    .returning();
  return c.json(ok(serialize(row)), 201);
});

attachmentRoutes.get('/:id/file', async (c) => {
  const row = await findVisible(c.get('db'), c.get('user'), c.req.param('id'));
  if (!row) return c.json(fail('見つかりません'), 404);
  const object = await c.env.ATTACHMENTS.get(row.r2Key);
  if (!object) return c.json(fail('ファイルが見つかりません'), 404);

  const inline = INLINE_TYPES.has(row.mimeType) && c.req.query('download') === undefined;
  const encoded = encodeURIComponent(row.fileName).replace(/['()*]/g, (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`);
  c.header('Content-Type', inline ? row.mimeType : 'application/octet-stream');
  c.header('Content-Length', String(object.size));
  c.header('Content-Disposition', `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encoded}`);
  c.header('X-Content-Type-Options', 'nosniff');
  // sandbox を付けると Chrome が PDF を表示しないため、実行だけを止める
  c.header('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'self'");
  return c.body(object.body);
});

attachmentRoutes.put('/:id', requireAdmin, async (c) => {
  const parsed = z.object({ visibility: z.enum(['members', 'admin']) }).safeParse(await c.req.json());
  if (!parsed.success) return c.json(fail('公開範囲を指定してください'), 400);
  const [row] = await c.get('db').update(attachments).set(parsed.data).where(eq(attachments.id, c.req.param('id'))).returning();
  return row ? c.json(ok(serialize(row))) : c.json(fail('見つかりません'), 404);
});

attachmentRoutes.delete('/:id', async (c) => {
  const db = c.get('db');
  const user = c.get('user');
  const row = await findVisible(db, user, c.req.param('id'));
  if (!row) return c.json(fail('見つかりません'), 404);
  if (user.role !== 'admin' && row.uploadedBy !== user.id) return c.json(fail('自分が入れたファイルだけ削除できます'), 403);
  await c.env.ATTACHMENTS.delete(row.r2Key);
  await db.delete(attachments).where(eq(attachments.id, row.id));
  return c.json(ok(null));
});
