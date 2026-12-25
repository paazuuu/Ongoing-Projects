-- ログイン機能より前に作った D1 を使い続ける場合だけ、schema.sql より先に1回流す。
--   npx wrangler d1 execute DB --file=./upgrade-auth.sql --remote
-- 以前の添付は公開範囲を決めていないので、ひとまず管理者のみにする。
ALTER TABLE attachments ADD COLUMN visibility TEXT NOT NULL DEFAULT 'members' CHECK (visibility IN ('members', 'admin'));
ALTER TABLE attachments ADD COLUMN uploaded_by TEXT;
ALTER TABLE attachments ADD COLUMN uploaded_by_name TEXT NOT NULL DEFAULT '';
UPDATE attachments SET visibility = 'admin';
ALTER TABLE comments ADD COLUMN author_id TEXT;
ALTER TABLE calendar_events ADD COLUMN created_by TEXT;
