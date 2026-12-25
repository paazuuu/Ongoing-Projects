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
| | 自分が入っている案件の内容・図面・写真を見たい | **自分の案件** |

`Ctrl` / `⌘` + `K` で、案件・JOB No.・顧客・作業員・画面をまとめて検索できます。

## 誰が何を見られるか

サーバーにつないだときは**ログインが必要**です。見える範囲は画面だけでなくサーバー側（`worker/src/lib/scope.ts` と各 `routes/`）で制限しているので、URL を知っていても範囲外のものは読めません。

| | 管理者 | 作業員 | ログインしていない人 |
|---|---|---|---|
| 案件・コメント・チェックリスト | すべて | **自分が入っている案件だけ**（書けるのはコメントとチェックの印） | 見えない |
| 添付ファイル | すべて | 自分の案件の「案件のメンバー」向けだけ。追加もできる | 見えない |
| 「管理者のみ」の添付（見積書など） | 見える | あることも分からない | 見えない |
| 予定・休み | すべて | **自分の分と全員向けだけ**。直せるのは自分で入れたもの | 見えない |
| ほかの作業員 | すべて | 同じ案件の人の名前と班だけ（資格・エリア・備考は見えない） | 見えない |

- **ログインの方法**: パスワードはありません。管理者が「利用者」画面で**招待リンク（QR）**を作り、本人が自分の端末で開きます。リンクは1回だけ・3日間有効です。
- **スマホをなくしたとき**: 「利用者」→「すべての端末をログアウト」で、すぐに見られなくなります。
- **退職したとき**: 作業員の一覧から削除すると、その時点で使えなくなります。
- ログアウトすると、その端末に残っていた案件や予定も消えます。90日間使わなければ自動でログアウトします。
- 添付ファイルは1つ25MBまで。HTML や SVG など悪用されうる形式は、画面で開かずダウンロードになります。

## アプリのように使う（PWA）

ストアを通さず、ホーム画面のアイコンから全画面で開けます。

- **追加のしかた**: スマホでは「マイスケジュール」に案内が出ます。PC も含めて「設定」→「ホーム画面に追加」からもできます。
- **iPhone**: 追加したアイコンから開くと、ログインし直しになることがあります。案内の中の「ログイン用のコードを出す」で、管理者に頼まず自分で入り直せます（15分・1回だけ有効）。
- **LINE で招待リンクを送る場合**: LINE の中ではなく、ふだんのブラウザで開くようにしてあります。それでもアプリの中で開いたときは、押す前に注意を出します。
- **圏外のとき**: 一度開いた端末なら、最後に読み込んだ案件と予定を見られます。変更はできません。**添付ファイルは圏外では開けません**（端末に残さないため）。
- **新しい版**: 画面に「新しい版があります」と出ます。入力中に勝手に切り替わることはありません。

アイコンを変えるときは `public/icon.svg` と、そこから書き出した PNG（`icon-192.png`・`icon-512.png`・`apple-touch-icon.png`）をそろえて直します。PWA の動作は `npm run build` した `dist/` で、https か localhost のときだけ確認できます（`npm run dev` では動きません）。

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

「設定」から、全データのバックアップ（JSON）の保存と読み込みができます（管理者だけ。読み込みは端末に保存しているときだけ。添付ファイルは含みません）。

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

権限のテストは `worker/` で `npm test`。ローカルに Worker・D1・R2 を立て、未ログインや他人のデータへのアクセスが拒否されることを確かめます。**API を変えたら必ず流してください。**

### サーバー（Cloudflare）を用意する

画面と API を1つの Worker から配信します。Cloudflare のアカウントと R2 の有効化が必要です。

**画面だけで進める場合**（main を更新するたびに自動で公開されます）

1. D1 で `ongoing-projects-db`、R2 で `ongoing-projects-attachments` を作る（名前は変えない）
2. D1 の Console に [`worker/schema.sql`](worker/schema.sql) の中身を貼り付けて実行する
3. Workers & Pages でこのリポジトリを取り込み、次のように設定する

   | 設定 | 値 |
   |---|---|
   | Worker の名前 | `ongoing-projects` |
   | ブランチ | `main` |
   | Build command | `npm run build` |
   | Deploy command | `npm run deploy` |
   | Root directory | `/`（空欄のまま） |

4. できた Worker の Settings → Variables and Secrets で、`SETUP_CODE` を **Secret** として登録する（20文字以上の、推測されない文字列）

**コマンドで進める場合**

```bash
npm install && npm run build                              # 画面を dist/ に作る
cd worker && npm install
npx wrangler login
npx wrangler d1 create ongoing-projects-db
npx wrangler r2 bucket create ongoing-projects-attachments
npx wrangler d1 execute DB --file=./schema.sql --remote
npx wrangler deploy
npx wrangler secret put SETUP_CODE                        # 20文字以上の、推測されない文字列
```

表示された URL を開き、`SETUP_CODE` と名前を入れると最初の管理者になります。管理者ができたあとは、このコードは使えません。あとは「作業員」を登録し、「利用者」から招待します。

- **R2 バケットの公開設定（r2.dev・カスタムドメイン）は有効にしないでください。** ログインなしでファイルを読めてしまいます。
- 管理者全員が入れなくなったときは、`npx wrangler d1 execute DB --remote --command "DELETE FROM users WHERE role='admin'"` で最初の登録からやり直せます。
- ログイン機能より前に作った D1 を使い続けるときだけ、先に `upgrade-auth.sql` を流してください。

手元で試すときは、`worker/.dev.vars` に `SETUP_CODE=...` を書き、`npx wrangler d1 execute DB --local --file=./schema.sql` のあと `npm run dev`。別の窓でルートの `npm run dev` を動かすと `/api` が中継されます。

| パス | 管理者 | 作業員 |
|---|---|---|
| `/api/health` `/api/auth/*` | ログイン不要（状態確認・ログイン） | 同左 |
| `/api/users` | 招待・権限・利用停止 | — |
| `/api/members` `/api/projects` `/api/external-partners` `/api/vehicles` `/api/labels` | 読み書き | 関係する分を読むだけ |
| `/api/calendar-events` | 読み書き | 自分の分 |
| `/api/projects/:id/checklist` `/api/checklist/:id` | 読み書き | 読む・印を付ける |
| `/api/projects/:id/comments` `/api/comments/:id` | 読み書き | 読む・書く・自分の分を消す |
| `/api/attachments?projectId=` `/api/attachments/:id/file` | 読み書き・公開範囲の変更 | 読む・追加・自分の分を消す |

テーブル定義は `worker/src/db/schema.ts`、作成用 SQL は `worker/schema.sql` です（変えるときは両方を直します）。

## 開発支援スキル（Claude Code）

`.claude/skills/` に UI/UX 設計支援（`ui-ux-pro-max` ほか）と計画立案支援（`planning-with-files`）を同梱しています。出典は `.claude/skills/README.md` を参照してください。

## ライセンス

MIT License
