# 記事の書き方

## 記事を置く場所

- 公開する記事は `posts/<slug>.md` に置きます。slug がそのまま URL の `/posts/<slug>/` になります
- slug は英小文字と数字とハイフンだけにします
- 書きかけの記事は `drafts/` に置きます。手元の dev server にだけ出て、公開するサイトには出ません
- このリポジトリは公開なので、`drafts/` の記事も push すると GitHub で読めます。見せたくないうちはコミットしないでおきます
- Zed のタスク「ブログ: 下書きを作る」を実行すると、今日の日付を入れた `drafts/<ランダムな名前>.md`（例: `sleepy-otter.md`）が作られ、Zed で開きます。ファイル名は仮のものなので、記事が固まったら `posts/<slug>.md` に名前を変えて移します
- 画像の URL に記事のファイル名は入りません。仮のファイル名のまま画像を上げても、あとから名前を変えられます
- 抜粋は、本文の最初の段落から作られます。トップページのほか、検索や共有で出る説明文と、RSS にも使われます
- 共有したときのカードには、本文の最初の画像が出ます。画像が無い記事は、題と説明文だけのカードになります

frontmatter は `title` と `date`（`YYYY-MM-DD`）の 2 つです。どちらかが欠けるとビルドが止まります。下書きの `title` は空のままでもプレビューでき、「無題（ファイル名）」と出ます。

```md
---
title: 記事のタイトル
date: 2026-11-23
---

最初の段落が抜粋になります。
```

## プレビューしながら書く

Zed はリポジトリのルートを開いておきます。タスクは、ルートの `.zed/tasks.json` から読まれます。

1. `drafts/` か `posts/` の記事を開いたまま、タスク「ブログ: 記事をプレビュー」を実行します
2. dev server が起動し、ブラウザで `/posts/<ファイル名>/` が開きます
3. Markdown を保存すると、ブラウザの表示が更新されます
4. 本文の文字数は、日付の横に出ます。公開した記事にも同じ数字が出ます

- 文字数に入るのは、記事に表示される文字です。空白と改行、本文に直接書いた URL、画像は数えません。コードの中の URL は数えます
- 画像は、dev server が `/images/` へのリクエストを本番の Worker に転送して表示します。R2 に上げた画像は、上げた直後から表示されます
- dev server は起動したままにしておきます。別の記事を見るときは、ブラウザで一覧から開きます
- dev server では、下書きもトップページと一覧に並びます。`posts/` に同じファイル名の記事があれば、下書きのほうを表示します
- 下書きを公開するときは、`posts/<slug>.md` に移してコミットします。移すまでは、本番のビルドに入りません

## 画像を載せる

画像は git に入れず、Cloudflare R2 のバケット `mittsmasa-blog-images` に置きます。ブログの Worker が `/images/<hash>.<ext>` で配ります。`<hash>` は画像の中身の SHA-256 の先頭 12 桁です。同じ画像を複数の記事に載せると、R2 の同じファイルを共有します。R2 から画像を消すときは、ほかの記事で使っていないか確かめます。

上げられる形式は png / jpg / jpeg / gif / webp です。SVG は同じオリジンでスクリプトが動きうるため受けません。

### Zed から上げる

1. Finder で画像ファイルをコピーするか、スクリーンショットをクリップボードに撮ります（`cmd-ctrl-shift-4`）
2. 記事の Markdown で、画像を置きたい行にカーソルを置いて `cmd-shift-v` を押します。キーの設定は「初回の準備」の 5 を見てください
3. 記事を保存してから画像を上げ、`![](/images/<hash>.png)` をカーソル行に入れます。カーソル行が空行ならその行に、文字があれば次の行に入ります。前後の段落とは空行で離します
4. `![]` の中に alt（画像の説明）を書きます

上げ終わるまでの数秒は、記事を編集しないでください。Zed の表示と、ファイルへの書き込みがぶつかります。失敗したときはターミナルにエラーが残ります。

### ターミナルから上げる

`blog/` で次を実行します。ファイルを省くとクリップボードから取ります。

```sh
fnox -P blog-images --no-defaults exec -- node apps/main/scripts/upload-image.ts path/to/image.png
```

`fnox exec` がリポジトリ直下の `fnox.toml` から Cloudflare の API トークンを復号し、cf に環境変数で渡します。準備は「初回の準備」を見てください。

## 初回の準備

一度だけ行います。手元には R2 だけを触れる API トークンを置き、`cf auth login` は使いません。`cf auth login` でログインすると、本番の Worker `mittsmasa-blog` も deploy できるようになります。CI の `environment: production` の承認を通らずに公開できてしまうためです。

1. Cloudflare のダッシュボードの「API トークン」で、カスタムトークンを作ります
   - 権限: アカウント / Workers R2 ストレージ / 編集（Workers R2 Storage: Edit）。ほかの権限は付けません
   - アカウントリソース: このブログのアカウントだけ
   - バケット単位の「Object Read & Write」は S3 互換 API 専用で、cf が使う Cloudflare REST API では通りません。そのためアカウント単位の R2 の権限にしています
2. トークンとアカウント ID を、リポジトリ直下の `fnox.toml` のプロファイル `blog-images` に age で暗号化して書きます。リポジトリ直下で実行し、値はプロンプトで入れます。書き込まれた暗号文はコミットします

   ```sh
   fnox -P blog-images set --provider age CLOUDFLARE_API_TOKEN
   fnox -P blog-images set --provider age CLOUDFLARE_ACCOUNT_ID
   ```

   - 復号に使う age の秘密鍵は、macOS の keychain（service `fnox`、account `age-key`）に置きます。暗号化は `fnox.toml` の公開鍵だけで済み、秘密鍵は復号するときに読みます
   - 新しい端末では、既存の秘密鍵（`AGE-SECRET-KEY-` で始まる 1 行）を `security add-generic-password -s fnox -a age-key -w` で keychain に登録します。値はプロンプトで入れます
   - 秘密鍵を失くしたら、`age-keygen` で鍵を作り直し、`fnox.toml` の `recipients` を新しい公開鍵に差し替えます。そのうえで Cloudflare のトークンを作り直し、2 つの値を set し直します
   - プロファイルを分けるのは、`fnox exec -- pnpm install` などほかのコマンドにトークンを渡さないためです

3. 以前に `wrangler login` していたら、手元に残っている wrangler の OAuth トークンを消します。wrangler は依存から外したので、一度だけ取ってきて消します: `pnpm dlx wrangler@4.173.1 logout`
4. バケットを作ります: `cd blog/apps/main && fnox -P blog-images --no-defaults exec -- vp exec cf r2 buckets create --name mittsmasa-blog-images`
5. Zed のキーにタスクを割り当てます。`~/.config/zed/keymap.json` に足します。Markdown を開いているときだけ効きます

```json
{
  "context": "Editor && extension == md",
  "bindings": {
    "cmd-shift-v": ["task::Spawn", { "task_name": "ブログ: 画像をアップロード" }]
  }
}
```

## D1 のマイグレーションを適用する

アナリティクスのテーブルは、`apps/main/migrations/` の SQL で作ります。SQL を足したら、PR をマージする前に `blog/apps/main` で次を実行します。

```sh
vp exec cf d1 migrations apply 2dd6414c-6f52-43ee-85f9-65d678913705
```

- 引数は D1 のデータベース ID です。`cloudflare.config.ts` の `DB` の `id` と同じ値です
- 既定で本番のデータベースに適用します。手元の dev で使うデータベースに適用するときは `--local` を付けます
- 適用済みの SQL は `d1_migrations` テーブルに記録されます。wrangler の既定と同じテーブルなので、wrangler で適用した分は流し直されません
- 本番に適用するには、D1 を編集できる API トークンが要ります。画像用の `blog-images` のトークンは R2 しか触れないので、ここでは使えません

適用を忘れたままマージすると、デプロイが「Check D1 migrations」で止まり、サイトは前の版のまま残ります。上のコマンドで適用してから、GitHub Actions の失敗したジョブを再実行します。この検査のために、CI の `CLOUDFLARE_API_TOKEN` には D1 の読み取り権限（D1: Read）が要ります。適用は手で行うので、編集権限は要りません。

## 閲覧数、読了、流入元を見る

`blog/` で次を実行します。Zed のタスク「ブログ: 閲覧数を見る」でも同じものが出ます。

```sh
fnox -P blog-analytics --no-defaults exec -- node apps/main/scripts/analytics-report.ts
```

直近 30 日を集計します。期間を変えるときは、末尾に `--days 7` のように付けます。

- 閲覧: 記事が開かれた回数。同じ人が開き直した分も数えます
- 人数: 記事を開いたブラウザの数。Cookie の匿名 ID で数えます
- 読了: 記事の末尾まで表示された回数。読了率は、読了を閲覧で割った値です
- 流入元: 訪問（30 分操作が無ければ切れるひと続きの閲覧）の最初のページの参照元です。記事から記事への移動は数えません
- （参照元なし）: URL の直接入力やブックマークのほか、参照元を渡さないアプリやサイトから来た分も入ります
- （サイト内から再開）: 30 分以上あけて、サイト内の別のページへ移った訪問です

### 初回の準備

D1 を読むだけの API トークンを、画像用とは別に作ります。一度だけ行います。

1. Cloudflare のダッシュボードの「API トークン」で、カスタムトークンを作ります
   - 権限: アカウント / D1 / 読み取り（D1: Read）。ほかの権限は付けません
   - アカウントリソース: このブログのアカウントだけ
2. リポジトリ直下で次を実行し、値をプロンプトで入れます。`fnox.toml` に書き込まれた暗号文はコミットします

   ```sh
   fnox -P blog-analytics set --provider age CLOUDFLARE_API_TOKEN
   fnox -P blog-analytics set --provider age CLOUDFLARE_ACCOUNT_ID
   ```

復号に使う鍵は画像用と同じです。新しい端末での登録は、「画像を載せる」のあとの「初回の準備」の 2 を見てください。

## Cloudflare に課金されないようにする

Workers を無料プランのまま使い、R2 の保存量を 10 GB 未満に保てば、課金は起きない見込みです。超えたら止まる上限は Cloudflare に無いので、仕組みと運用で無料枠に収めます。

### 課金を止める設定が無い理由

Cloudflare の spending limit（利用額の上限）は、Workers と Durable Objects だけが対象です。R2 は対象外と明記されています。上限は 0 ドルにできず、請求額の上限を保証しないとも書かれています（[Spend management](https://developers.cloudflare.com/billing/manage/spend-management/)）。R2 の Pricing のページにも、無料枠を超えたら止まるという記述はありません（[R2 Pricing](https://developers.cloudflare.com/r2/pricing/)）。

### 無料枠に収まる理由

課金されうるのは R2 だけです。Workers の無料プランは、超えても課金されず、エラーを返します。

- Workers: 無料プランの上限は 1 日 10 万リクエストです。超えると課金ではなく Error 1027 を返します（[Limits](https://developers.cloudflare.com/workers/platform/limits/)）
- 静的アセット: 記事や CSS へのリクエストは無料で、回数の上限もありません（[Pricing](https://developers.cloudflare.com/workers/platform/pricing/)）
- R2 の読み出し: 無料枠は月 1000 万回です（Class B 操作）。画像は Worker を通してしか読まず、1 リクエストで 1 回しか読みません。Workers の上限から、読み出しは多くても月 310 万回（10 万回 × 31 日）です
- R2 の書き込み: 無料枠は月 100 万回です（Class A 操作）。書き込むのは画像のアップロードだけです
- R2 の保存量: 無料枠は 10 GB です。読み出しと違って Worker では抑えられないので、上げる画像の量で管理します

Worker は、一度 R2 から返した画像を Cache API に置き、次からはキャッシュから返します。読み出しはさらに減ります。キャッシュのキーからはクエリ文字列を外しているので、`?v=1` のようなクエリを付けて R2 を何度も読ませることはできません。一方、存在しないパスは 404 をキャッシュしないので、毎回 R2 を読みます。それでも 1 リクエストで 1 回なので、月 310 万回の上限は変わりません。キャッシュはデータセンターごとで、データセンターごとの初回は R2 を読みます（[Cache API](https://developers.cloudflare.com/workers/runtime-apis/cache/)）。

### この見込みが崩れる条件

次の 3 つのどれかに当たると、R2 の無料枠を超える可能性があります。ダッシュボードで確かめてください。画面の項目名は、ドキュメントでは確かめていません。

1. Workers を有料プランにした。1 日 10 万リクエストの上限が外れ、R2 の読み出しも上限が無くなります。Workers のプランが無料プランのままか確かめます
2. バケットを r2.dev や custom domain で公開した。Worker を通らずに R2 を読めるようになります。R2 のバケット `mittsmasa-blog-images` の設定で、公開がオフか確かめます
3. 保存量が 10 GB に近づいた。R2 のバケットの概要で保存量を見ます

`*.workers.dev` で Cache API が効くかは、ドキュメントに書かれておらず未確認です。効かなくても、上の 310 万回の上限は変わりません。

### 超えたときに気づく通知（Budget alert）

念のため、請求額の通知を設定します。アカウント全体の従量課金の額が、決めた金額を超えたらメールが届きます。R2 の利用額もこの合計に入ります。利用は止まりません（[Budget alerts](https://developers.cloudflare.com/billing/manage/budget-alerts/)）。Pay-as-you-go のアカウントだけで使えます。

1. Cloudflare のダッシュボードで「Manage Account」→「Billing」→「Billable Usage」を開きます
2. 「Create budget alert」を選びます
3. 金額を 1 ドルにして保存します。少しでも課金されたら届きます
