# 工事・請負プロジェクト管理（仮）

土木・建築などの工事と請負案件について、**案件づくり・人員の割り振り・予定の確認**をまとめて行う Web アプリです。
PC でもスマホでも使えます（ホーム画面に追加すればアプリのように開けます）。

## 使う人と画面

| 使う人 | したいこと | 画面 |
|---|---|---|
| 案件を作る人・管理職 | 今日の現場と、足りない人員・重なりを知りたい | **ホーム** |
| | 誰がいつどこにいるかを月で見渡し、そのまま配置や休みを入れたい | **操配表**（作業員 × 日。A4横で印刷） |
| | 案件と予定を月で見たい（TimeTree 風） | **カレンダー** |
| | 進み具合を動かしたい（Jooto 風） | **ステータスボード** |
| | JOB No. や顧客名で探したい、過去や削除済みを見たい | **案件一覧** |
| | 紙で配りたい | **作業計画表**（日次・A4縦） |
| 現場に出る人 | 自分がいつ・どこへ・誰と行くか、連絡係は誰か | **マイスケジュール** |

`Ctrl` / `⌘` + `K` で、案件・JOB No.・顧客・作業員・画面をまとめて検索できます。

## 配置のきまり

- **日程が1日でも重なる人は選べません**。例: 9/1〜9/10 に出張している人は、9/7 の別の案件に配置できません。理由も表示します。
- 年休・病欠・段取り・移動など「現場に出られない予定」がある日も配置できません。会議・待機・リモートなどは制限しません（`src/utils/eventTypes.ts`）。
- 社有車両も、同じ日程に別の案件で使っていれば選べません。
- 対応エリアや稼働時間が合わない人には注意を出しますが、配置はできます。
- あとから日程変更や休みの登録で重なったときは、ホーム・ボード・案件・マイスケジュールで知らせます。
- リーダーと連絡係は、案件の画面で押すだけで切り替えられます。
- 終了日は、何もしなければ開始日と同じ（当日）になります。

既存 Excel（操配表・作業計画表）の欄との対応は [docs/excel-field-mapping.md](docs/excel-field-mapping.md) にまとめています。**欄を落とさないための台帳**なので、項目を変えるときは一緒に更新してください。

## データの保存先

起動時に API へ接続できるかを確かめ、保存先を自動で決めます。左下（スマホは「メニュー」の下）に今の状態が出ます。

| 表示 | 状態 |
|---|---|
| この端末に保存しています | API がないとき。ブラウザ（localStorage）に保存。ほかの端末とは共有されません |
| サーバーに保存済み | API に接続中。変更した分だけを自動で送ります |
| 保存できていません | 送信に失敗。変更は保持しており、「もう一度保存」で送り直せます |
| サーバーに接続できません | 前回読み込んだ内容を閲覧のみで表示します |

「設定」から、全データのバックアップ（JSON）の保存と読み込みができます（読み込みは端末に保存しているときだけ）。

## 開発

```bash
npm install
npm run dev        # 開発サーバー
npm test           # 空き判定・競合・日付などの単体テスト
npm run typecheck
npm run build      # dist/ に出力。どの静的ホスティングにも置けます
```

- 画面: Vite + React 18 + TypeScript + Tailwind CSS、Radix UI（shadcn/ui 方式の部品）、cmdk、sonner、@hello-pangea/dnd
- 状態: zustand / 画面遷移: React Router（ハッシュ方式。URL の共有と「戻る」が使えます）
- API: `worker/` — Cloudflare Workers + Hono + D1 + drizzle

```
src/
  pages/        画面
  components/   ui（部品）・layout（枠・検索・設定）・shared（案件や作業員の表示）
  store/        データと操作（useStore）、保存（sync・storage）
  utils/        業務のきまり（空き判定・競合・人数・勤怠種別・祝日 など）
  lib/          日付・API・色などの共通処理
  tests/        単体テスト
```

> `app/`・`hooks/`・`lib/`（ルート直下）は「茶茶日和」という別の Expo アプリのもので、このアプリからは使っていません。

### API（Cloudflare D1）を用意する

> **注意:** 今の API には**ログイン（認証）がありません**。URL を知っている人は誰でも読み書きできます。
> 氏名や休暇の情報を扱うので、公開する前に Cloudflare Access などで利用者を制限してください。

```bash
cd worker
npm install
npx wrangler d1 create ongoing-projects-db              # 出力の database_id を wrangler.toml へ
npx wrangler d1 execute DB --file=./schema.sql --remote  # 手元で試すときは --local
npm run deploy
```

`wrangler.toml` の `ALLOWED_ORIGIN` に画面の URL を、画面側の `.env` の `VITE_API_BASE_URL` に Worker の URL を設定してビルドします。

| パス | 操作 |
|---|---|
| `/api/health` | GET |
| `/api/members` `/api/projects` `/api/external-partners` | GET / PUT |
| `/api/vehicles` | GET / PUT / DELETE `/:id` |
| `/api/labels` `/api/calendar-events` | GET / POST / PUT `/:id` / DELETE `/:id` |
| `/api/projects/:id/checklist` `/api/projects/:id/comments` | GET / POST |
| `/api/checklist/:id` | PUT / DELETE |
| `/api/comments/:id` | DELETE |
| `/api/attachments` | GET / POST / DELETE（画面は未実装） |

テーブル定義は `worker/src/db/schema.ts`、作成用 SQL は `worker/schema.sql` です。

## 開発支援スキル（Claude Code）

`.claude/skills/` に UI/UX 設計支援（`ui-ux-pro-max` ほか）と計画立案支援（`planning-with-files`）を同梱しています。出典は `.claude/skills/README.md` を参照してください。

## ライセンス

MIT License
