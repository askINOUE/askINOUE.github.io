# INOUE — 作品とブログのサイト

GitHub Pages(Jekyll)で動く個人サイトです。ビルド作業は不要で、ファイルを追加・編集して push すれば数分で反映されます。

## 公開する手順(はじめの1回)

1. GitHub で新しいリポジトリを作る
   - 名前を `ユーザー名.github.io` にすると、URL が `https://ユーザー名.github.io/` になります(おすすめ)
   - 別の名前(例: `portfolio`)にした場合は、`_config.yml` の `baseurl` を `"/portfolio"` に変える
2. このフォルダの中身をすべてリポジトリにアップロードする
   - ブラウザだけで行う場合: リポジトリの「Add file → Upload files」にフォルダの中身をドラッグ
   - コマンドの場合:
     ```
     git init && git add . && git commit -m "first commit"
     git branch -M main
     git remote add origin https://github.com/ユーザー名/リポジトリ名.git
     git push -u origin main
     ```
3. リポジトリの **Settings → Pages** で、Source を「Deploy from a branch」、Branch を `main` / `(root)` にして Save
4. 数分後、表示された URL でサイトが開きます

## お問い合わせフォームの設定

1. https://formspree.io に登録し、New Form でフォームを作る(通知先は自分のメール)
2. 表示されるエンドポイント `https://formspree.io/f/xxxxxxx` の `xxxxxxx` をコピー
3. `_config.yml` の `formspree_id: ""` に貼る → push
4. 送信された内容はメールで届きます(無料プランは月50件まで)

## 作品を追加する

`_works/` フォルダの `sample-a.md` をコピーして、新しい名前(例: `face-game.md`)で保存します。ファイル名がそのまま URL(`/works/face-game/`)になるので、英数字とハイフンにしてください。

- 上の `---` で挟まれた部分が作品データ(タイトル・日付・タグ・技法・サイズなど)
- 下の部分が日本語の解説(Markdown)。英語の解説は `body_en:` に書く
- 画像は `assets/images/works/` に置き、`images:` にパスを並べる。1枚目がサムネイル
- 動画は `videos:` に YouTube / Vimeo の URL、または mp4 のパスを書く
- 使わない項目は消すか空欄で OK(ページに表示されません)
- サンプル(`sample-a/b/c.md`)は不要になったら削除

## ブログを書く

`_posts/` に `YYYY-MM-DD-英数字のタイトル.md` という名前のファイルを作ります。

```
---
title: 記事のタイトル
---

本文を Markdown で書く。

## 見出し

画像は ![説明](/assets/images/xxx.jpg) で入れられます。
```

## よく触る場所

| 変えたいもの | ファイル |
|---|---|
| サイト名・肩書き・フォームID | `_config.yml` |
| プロフィール・経歴 | `about.md` |
| お問い合わせの案内文 | `contact.html` |
| 色・フォント・レイアウト | `assets/css/style.css`(先頭の `--accent` がテーマカラー) |
| 目のカーソルの動き | `assets/js/site.js` |
| ヘッダー・フッター | `_layouts/default.html` |
| 作品ページの並び | `_layouts/work.html` |

## 手元でプレビューしたいとき(任意)

Ruby が入っていれば:

```
bundle install
bundle exec jekyll serve
```

→ http://localhost:4000 で確認できます。

## ブログのコメント欄(Cloudflare)

コメントは Cloudflare(無料)に保存し、投稿があるとスマホの通知アプリ「ntfy」に届きます。
`_config.yml` の `comments_api` と `turnstile_sitekey` を入れるまで、コメント欄は表示されません。

1. **Cloudflare に登録**:https://dash.cloudflare.com/sign-up
2. **Turnstile(人間確認)を作る**:左メニュー「Turnstile」→「ウィジェットを追加」
   - ホスト名に `askinoue.github.io` を追加 → 作成
   - 表示された **サイトキー** と **シークレットキー** を控える
3. **保存場所(KV)を作る**:「ストレージとデータベース」→「Workers KV」→「作成」→ 名前 `COMMENTS`
4. **Worker を作る**:「Workers & Pages」→「作成」→「Hello World から始める」→ 名前 `blog-comments` → デプロイ
   - 「コードを編集」で中身を全部消し、`cloudflare/comments-worker.js` の中身を貼り付けて「デプロイ」
5. **Worker の設定**(Worker の「設定」タブ)
   - バインディング → 追加 → KV 名前空間:変数名 `COMMENTS`、名前空間 `COMMENTS`
   - 変数とシークレット → 追加
     - `ALLOWED_ORIGIN`(テキスト):`https://askinoue.github.io`
     - `TURNSTILE_SECRET`(シークレット):手順2のシークレットキー
     - `DELETE_SECRET`(シークレット):長いランダムな英数字
     - `NTFY_TOPIC`(シークレット):他人に推測されない長いトピック名
6. **通知アプリ**:スマホに「ntfy」アプリを入れ、「+」→ 手順5の `NTFY_TOPIC` と同じ名前を購読
7. **サイトに設定**:`_config.yml` の `comments_api` に Worker の URL(`https://blog-comments.〇〇.workers.dev`)、`turnstile_sitekey` にサイトキーを入れる

### コメントを消したいとき

通知の「削除する」ボタンから確認画面を開いて削除できます(削除したコメントは「このコメントは削除されました」と表示)。
