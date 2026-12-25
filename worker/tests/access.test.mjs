// 見えてはいけないものが見えないことを、実際の Worker + D1 + R2（ローカル）に直接リクエストして確かめる。
//   npm test
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const PORT = 8799;
const BASE = `http://localhost:${PORT}`;
const SETUP = 'test-setup-code-0123456789';
const env = { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false' };
const wrangler = join(import.meta.dirname, '../node_modules/wrangler/bin/wrangler.js');
const cwd = join(import.meta.dirname, '..');
const state = mkdtempSync(join(tmpdir(), 'koji-'));
let server;

/** Cookie を覚える、1人分のブラウザ */
const client = () => {
  let cookie = '';
  const call = async (method, path, body, headers = {}) => {
    const isForm = body instanceof FormData;
    const res = await fetch(BASE + path, {
      method,
      headers: { ...(cookie ? { cookie } : {}), ...(body && !isForm ? { 'content-type': 'application/json' } : {}), ...headers },
      body: body ? (isForm ? body : JSON.stringify(body)) : undefined,
    });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0].endsWith('=') ? '' : set.split(';')[0];
    const json = res.headers.get('content-type')?.includes('json') ? await res.json() : null;
    if (!json) await res.body?.cancel();
    return { status: res.status, data: json?.data, error: json?.error, headers: res.headers, setCookie: set };
  };
  return { call, get: (p, h) => call('GET', p, undefined, h), cookie: () => cookie };
};

const admin = client();
const taro = client(); // 案件Aだけに入っている作業員
const anon = client();
const day = '2030-01-10';
const member = (id, name) => ({ id, name, team: '1班', qualifications: ['玉掛け'], availableHours: { start: '08:00', end: '17:00' }, availableAreas: ['東京都'], notes: `${name}の秘密メモ` });
const project = (id, assignedMembers, extra = {}) => ({ id, name: `案件${id}`, date: day, workTime: { start: '08:00', end: '17:00' }, location: '東京都', assignedMembers, ...extra });
const upload = (c, projectId, name, type, content, visibility) => {
  const form = new FormData();
  form.set('file', new File([content], name, { type }));
  form.set('projectId', projectId);
  if (visibility) form.set('visibility', visibility);
  return c.call('POST', '/api/attachments', form);
};
const files = {};

before(async () => {
  mkdirSync(join(cwd, '../dist'), { recursive: true });
  execFileSync(process.execPath, [wrangler, 'd1', 'execute', 'DB', '--local', '--persist-to', state, '--file=./schema.sql'], { cwd, env, stdio: 'pipe' });
  server = spawn(process.execPath, [wrangler, 'dev', '--local', '--port', String(PORT), '--persist-to', state, '--var', `SETUP_CODE:${SETUP}`], { cwd, env, stdio: 'pipe' });
  for (let i = 0; i < 100; i++) {
    if (await fetch(`${BASE}/api/health`).then((r) => r.ok, () => false)) break;
    await new Promise((r) => setTimeout(r, 200));
  }

  assert.equal((await anon.call('POST', '/api/auth/setup', { code: 'x'.repeat(26), name: '侵入者' })).status, 403, '違う初期設定コードは拒否');
  assert.equal((await admin.call('POST', '/api/auth/setup', { code: SETUP, name: '管理 一郎' })).status, 201);
  for (const m of [member('taro', '太郎'), member('hana', '花子'), member('jiro', '次郎')]) await admin.call('PUT', '/api/members', m);
  for (const id of ['p-a', 'p-b']) await admin.call('PUT', '/api/external-partners', { id: `partner-${id}`, name: `業者${id}` });
  for (const id of ['p-a', 'p-b']) await admin.call('PUT', '/api/vehicles', { id: `car-${id}`, name: `車${id}` });
  const more = (id) => ({ externalPartners: [{ partnerId: `partner-${id}`, memberCount: 1 }], assignedVehicleIds: [`car-${id}`] });
  assert.equal((await admin.call('PUT', '/api/projects', project('p-a', ['taro', 'hana'], more('p-a')))).status, 200);
  assert.equal((await admin.call('PUT', '/api/projects', project('p-b', ['jiro'], more('p-b')))).status, 200);
  const event = (id, title, memberIds) => ({ id, title, date: day, memberIds, eventType: 'nenkyu' });
  for (const e of [event('e-taro', '太郎の年休', ['taro']), event('e-hana', '花子の通院', ['hana']), event('e-both', '研修', ['taro', 'hana']), event('e-all', '朝礼', [])])
    await admin.call('POST', '/api/calendar-events', e);
  files.shared = (await upload(admin, 'p-a', '図面.pdf', 'application/pdf', '%PDF-1.4 a')).data.id;
  files.secret = (await upload(admin, 'p-a', '見積書.pdf', 'application/pdf', '%PDF-1.4 b', 'admin')).data.id;
  files.other = (await upload(admin, 'p-b', '別案件.pdf', 'application/pdf', '%PDF-1.4 c')).data.id;
  const invite = await admin.call('POST', '/api/users/invite', { memberId: 'taro' });
  assert.equal((await taro.call('POST', '/api/auth/join', { code: invite.data.code.toLowerCase() })).status, 201);
  files.usedCode = invite.data.code;
});

after(() => {
  server?.kill();
  rmSync(state, { recursive: true, force: true });
});

test('ログインしていない人には何も見せない', async () => {
  for (const path of ['members', 'projects', 'external-partners', 'labels', 'vehicles', 'calendar-events', 'users', 'attachments?projectId=p-a', `attachments/${files.shared}/file`, 'projects/p-a/comments', 'projects/p-a/checklist'])
    assert.equal((await anon.get(`/api/${path}`)).status, 401, path);
  assert.equal((await anon.call('PUT', '/api/projects', project('x', []))).status, 401);
  assert.equal((await anon.get('/api/projects', { cookie: '__Host-session=deadbeef' })).status, 401);
  assert.deepEqual((await anon.get('/api/auth/me')).data, { user: null, needsSetup: false });
});

test('変わった書き方のURLでも、ログイン確認をすり抜けられない', async () => {
  for (const path of ['labels%0A', 'labels%0D', 'labels%E2%80%A8', 'labels/', '/labels', 'x/../labels', 'labels%2F', 'labels;x', 'LABELS', 'auth/../labels', 'auth/%2e%2e/projects', 'health/../projects', `attachments/${files.shared}/file%0A`]) {
    const res = await anon.get(`/api/${path}`);
    assert.ok(res.status === 401 || res.status === 404, `${path} → ${res.status}`);
    assert.equal(res.data ?? null, null, path);
  }
});

test('管理者ができたあとは、初期設定コードを知っていても使えない', async () => {
  assert.equal((await anon.call('POST', '/api/auth/setup', { code: SETUP, name: '侵入者' })).status, 403);
});

test('招待コードは1回だけ。でたらめ・使用済みは拒否', async () => {
  assert.equal((await client().call('POST', '/api/auth/join', { code: files.usedCode })).status, 403);
  assert.equal((await client().call('POST', '/api/auth/join', { code: '0000000000000000' })).status, 403);
  const { code } = (await admin.call('POST', '/api/users/invite', { memberId: 'jiro' })).data;
  const results = await Promise.all([1, 2, 3, 4].map(() => client().call('POST', '/api/auth/join', { code })));
  assert.equal(results.filter((r) => r.status === 201).length, 1, '同時に使っても入れるのは1人');
});

test('Cookie は JavaScript から読めず、他サイトから送られない', async () => {
  const c = client();
  const { code } = (await admin.call('POST', '/api/users/invite', { memberId: 'hana' })).data;
  const { setCookie } = await c.call('POST', '/api/auth/join', { code });
  for (const attr of [/^__Host-session=[0-9a-f]{64};/, /HttpOnly/i, /Secure/i, /SameSite=Lax/i]) assert.match(setCookie, attr);
});

test('他サイトからの操作は、ログイン中でも拒否', async () => {
  for (const h of [{ 'sec-fetch-site': 'cross-site' }, { 'sec-fetch-site': 'same-site' }, { origin: 'https://evil.example' }, { origin: 'null' }])
    assert.equal((await admin.call('PUT', '/api/labels/x', { name: 'x' }, h)).status, 403, JSON.stringify(h));
});

test('作業員に見えるのは、自分の案件・自分の予定・関係する相手の名前だけ', async () => {
  assert.deepEqual((await taro.get('/api/projects')).data.map((p) => p.id), ['p-a']);
  assert.deepEqual((await taro.get('/api/external-partners')).data.map((p) => p.id), ['partner-p-a']);
  assert.deepEqual((await taro.get('/api/vehicles')).data.map((v) => v.id), ['car-p-a']);

  const events = (await taro.get('/api/calendar-events')).data;
  assert.deepEqual(events.map((e) => e.id).sort(), ['e-all', 'e-both', 'e-taro']);
  assert.deepEqual(events.find((e) => e.id === 'e-both').memberIds, ['taro'], '一緒の人の名前は伏せる');

  const res = await taro.get('/api/members');
  assert.deepEqual(res.data.map((m) => m.id).sort(), ['hana', 'taro']);
  const hana = res.data.find((m) => m.id === 'hana');
  assert.deepEqual([hana.qualifications, hana.availableAreas], [[], []]);
  assert.ok(!JSON.stringify(res.data).includes('秘密メモ'), '管理者のメモは本人にも出さない');
  assert.equal(res.headers.get('cache-control'), 'private, no-store');
});

test('作業員は、他人の案件にもファイルにもURLを知っていても入れない', async () => {
  for (const path of ['projects/p-b/comments', 'projects/p-b/checklist', 'attachments?projectId=p-b', `attachments/${files.other}/file`, `attachments/${files.secret}/file`])
    assert.equal((await taro.get(`/api/${path}`)).status, 404, path);
  assert.equal((await taro.call('POST', '/api/projects/p-b/comments', { body: 'x' })).status, 404);
  assert.equal((await upload(taro, 'p-b', 'x.txt', 'text/plain', 'x')).status, 404);
  assert.deepEqual((await taro.get('/api/attachments?projectId=p-a')).data.map((f) => f.id), [files.shared], '管理者のみのファイルは一覧にも出ない');
  assert.equal((await taro.get(`/api/attachments/${files.shared}/file`)).status, 200);
});

test('作業員は、管理者の操作ができない', async () => {
  const denied = [
    ['PUT', '/api/projects', project('p-a', ['taro'])], ['PUT', '/api/members', member('taro', '改ざん')],
    ['PUT', '/api/external-partners', { name: 'x' }], ['PUT', '/api/vehicles', { name: 'x' }], ['DELETE', '/api/vehicles/car-p-a'],
    ['POST', '/api/labels', { name: 'x', color: '#000000' }], ['POST', '/api/projects/p-a/checklist', { content: 'x' }],
    ['GET', '/api/users'], ['POST', '/api/users/invite', { name: '自分を管理者に' }], ['POST', '/api/users/invite', { memberId: 'jiro' }],
    ['PUT', `/api/attachments/${files.shared}`, { visibility: 'admin' }], ['DELETE', `/api/attachments/${files.shared}`],
  ];
  for (const [method, path, body] of denied) assert.equal((await taro.call(method, path, body)).status, 403, `${method} ${path}`);
});

test('作業員が書ける予定は、自分で入れた自分の分だけ', async () => {
  const mine = { id: 'mine', title: '休み希望', date: day, memberIds: ['taro'] };
  assert.equal((await taro.call('PUT', '/api/calendar-events/mine', mine)).status, 200);
  assert.equal((await taro.call('PUT', '/api/calendar-events/mine', { ...mine, title: '変更' })).status, 200);
  for (const [id, body] of [['n1', { ...mine, memberIds: ['hana'] }], ['n2', { ...mine, memberIds: [] }], ['n3', { ...mine, memberIds: ['taro', 'hana'] }], ['e-taro', mine], ['e-hana', mine], ['e-all', mine]])
    assert.equal((await taro.call('PUT', `/api/calendar-events/${id}`, body)).status, 403, id);
  assert.equal((await taro.call('POST', '/api/calendar-events', { ...mine, id: 'e-hana' })).status, 403, '他人の予定をIDで上書き');
  for (const id of ['e-taro', 'e-hana', 'e-all']) assert.equal((await taro.call('DELETE', `/api/calendar-events/${id}`)).status, 403, id);
  assert.equal((await taro.call('DELETE', '/api/calendar-events/mine')).status, 200);
});

test('コメントの名前は詐称できず、他人のコメントは消せない', async () => {
  const posted = await taro.call('POST', '/api/projects/p-a/comments', { authorName: '社長', body: 'こんにちは' });
  assert.equal(posted.data.authorName, '太郎');
  const boss = await admin.call('POST', '/api/projects/p-a/comments', { body: '連絡' });
  assert.equal((await taro.call('DELETE', `/api/comments/${boss.data.id}`)).status, 403);
  assert.equal((await taro.call('DELETE', `/api/comments/${posted.data.id}`)).status, 200);
});

test('作業員はチェックの印だけ変えられ、文面は変えられない', async () => {
  const { id } = (await admin.call('POST', '/api/projects/p-a/checklist', { content: '許可証' })).data;
  const other = (await admin.call('POST', '/api/projects/p-b/checklist', { content: '別' })).data.id;
  const res = await taro.call('PUT', `/api/checklist/${id}`, { isDone: true, content: '改ざん' });
  assert.deepEqual([res.data.isDone, res.data.content], [true, '許可証']);
  assert.equal((await taro.call('PUT', `/api/checklist/${other}`, { isDone: true })).status, 404);
  assert.equal((await taro.call('DELETE', `/api/checklist/${id}`)).status, 403);
});

test('危ない形式のファイルは画面内で開かせない', async () => {
  const evil = await upload(taro, 'p-a', 'a"\r\nX-Evil: 1/../図.svg', 'image/svg+xml', '<svg onload="alert(1)"/>', 'admin');
  assert.equal(evil.data.visibility, 'members');
  const res = await taro.get(`/api/attachments/${evil.data.id}/file`);
  assert.equal(res.headers.get('content-type'), 'application/octet-stream');
  assert.match(res.headers.get('content-disposition'), /^attachment;/);
  assert.equal(res.headers.get('x-evil'), null);
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  assert.match((await taro.get(`/api/attachments/${files.shared}/file`)).headers.get('content-disposition'), /^inline;/);
  assert.equal((await upload(taro, 'p-a', 'big.bin', '', new Uint8Array(25 * 1024 * 1024 + 1))).status, 413);
  assert.equal((await taro.call('DELETE', `/api/attachments/${evil.data.id}`)).status, 200, '自分が上げたものは消せる');
});

test('案件から外れた・端末を止められた・退職した人は、すぐ見られなくなる', async () => {
  await admin.call('PUT', '/api/projects', project('p-a', ['hana']));
  assert.deepEqual((await taro.get('/api/projects')).data, []);
  assert.equal((await taro.get(`/api/attachments/${files.shared}/file`)).status, 404);

  await admin.call('PUT', '/api/members', { ...member('taro', '太郎'), isActive: false });
  assert.equal((await taro.get('/api/projects')).status, 401, '作業員マスタから削除');
  await admin.call('PUT', '/api/members', member('taro', '太郎'));

  const again = client();
  const { code } = (await admin.call('POST', '/api/users/invite', { memberId: 'taro' })).data;
  await again.call('POST', '/api/auth/join', { code });
  assert.equal((await again.get('/api/projects')).status, 200);
  const user = (await admin.get('/api/users')).data.find((u) => u.memberId === 'taro');
  await admin.call('POST', `/api/users/${user.id}/signout`);
  assert.equal((await again.get('/api/projects')).status, 401, '全端末からログアウト');
});

test('管理者は自分を外せない。ログアウト後の Cookie は使えない', async () => {
  const me = (await admin.get('/api/auth/me')).data.user;
  assert.equal((await admin.call('PUT', `/api/users/${me.id}/role`, { role: 'worker' })).status, 400);
  assert.equal((await admin.call('DELETE', `/api/users/${me.id}`)).status, 400);
  const old = admin.cookie();
  const device = client();
  await device.call('POST', '/api/auth/join', { code: (await admin.call('POST', '/api/auth/device-code')).data.code });
  assert.equal((await device.get('/api/auth/me')).data.user.id, me.id, '別の端末を追加できる');
  await admin.call('POST', '/api/auth/logout');
  assert.equal((await anon.get('/api/projects', { cookie: old })).status, 401);
  assert.equal((await device.get('/api/projects')).status, 200);
});
