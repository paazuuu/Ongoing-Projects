import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { secureHeaders } from 'hono/secure-headers';
import type { AppEnv } from './bindings';
import { getDb } from './db/client';
import { requireUser, sameOriginOnly } from './lib/auth';
import { fail } from './lib/response';
import { healthRoutes } from './routes/health';
import { authRoutes } from './routes/auth';
import { userRoutes } from './routes/users';
import { memberRoutes } from './routes/members';
import { externalPartnerRoutes } from './routes/externalPartners';
import { projectRoutes } from './routes/projects';
import { labelRoutes } from './routes/labels';
import { checklistRoutes } from './routes/checklist';
import { commentRoutes } from './routes/comments';
import { attachmentRoutes, MAX_FILE_BYTES } from './routes/attachments';
import { vehicleRoutes } from './routes/vehicles';
import { calendarEventRoutes } from './routes/calendarEvents';

const app = new Hono<AppEnv>();
const JSON_LIMIT = 1024 * 1024;

app.use('/api/*', secureHeaders({ referrerPolicy: 'no-referrer' }));
app.use('/api/*', async (c, next) => {
  c.set('db', getDb(c.env.DB));
  await next();
  // 途中の機器やブラウザに個人情報を残さない
  c.header('Cache-Control', 'private, no-store');
});
app.use('/api/*', sameOriginOnly);
app.use('/api/*', (c, next) =>
  bodyLimit({
    // フォーム形式の付加情報の分だけ少し余裕を持たせる
    maxSize: c.req.path === '/api/attachments' ? MAX_FILE_BYTES + 64 * 1024 : JSON_LIMIT,
    onError: (ctx) => ctx.json(fail('データが大きすぎます'), 413),
  })(c, next)
);

// ここまではログイン不要
app.route('/api/health', healthRoutes);
app.route('/api/auth', authRoutes);

// ここから下は、すべてログインが必要
app.use('/api/*', requireUser);
app.route('/api/users', userRoutes);
app.route('/api/members', memberRoutes);
app.route('/api/external-partners', externalPartnerRoutes);
app.route('/api/projects', projectRoutes);
app.route('/api/labels', labelRoutes);
app.route('/api', checklistRoutes);
app.route('/api', commentRoutes);
app.route('/api/attachments', attachmentRoutes);
app.route('/api/vehicles', vehicleRoutes);
app.route('/api/calendar-events', calendarEventRoutes);

app.notFound((c) => c.json(fail('見つかりません'), 404));
app.onError((error, c) => {
  console.error(error);
  return error instanceof SyntaxError ? c.json(fail('送信内容の形式が違います'), 400) : c.json(fail('サーバーでエラーが起きました'), 500);
});

export default app;
