# homepage

[asasigure.com](https://asasigure.com) のソースです。Astro で作り、部品は React で書きます。

## 使い方

Node.js 22 で動きます。

```sh
npm ci
npm run dev      # http://localhost:4321
npm run build && npm run preview   # ビルドしたものを、Vercel と同じ振り分けで開く
npm run check    # CI と同じ検査をまとめて実行
npm run format   # 書き方をそろえる
```

`npm test` は、ビルドした全ページをブラウザで開いて調べます。はじめに `npx playwright install chromium` が要ります。

写真を足したら、`npm run photos:clean` で撮影場所などの情報を消してからコミットします。

## 記事・お気に入り・写真を足す

`src/content/blog/` か `src/content/favorites/` に、Markdown のファイルを1つ足します。ファイル名が URL になります。

```md
---
title: 記事の題名
date: 2027-01-01
kind: 暮らし
description: 一覧に出る書き出し。お気に入りなら、好きな理由。
---

ここに本文を書きます。
```

お気に入りには、本文を書きません。書いてもサイトには出ず、書く画面で直すと消えます。

写真は、画像と、同じ名前の Markdown を `src/content/photo/` に並べて置きます。コミットの前に `npm run photos:clean` を通します。

```md
---
title: 雲の切れ間
date: 2027-01-01
description: 雨がやんで、少しだけ光が差した。
image: ./break-in-clouds.jpg
alt: 雲の切れ間から差す光と、静かな水面
---
```

記事の本文では、改行がそのまま改行になります。

記事に写真を入れるときは、画像を同じフォルダに置き、1行に `![読み上げ用の説明](./rain.webp "添え書き")` と書きます。説明と添え書きは、なくても構いません。書く画面から入れた写真は `photo-` で始まる名前になり、どの記事からも使われなくなると消えます。

写真の `date` は撮影日です。分からなければ、行ごと省けます。

ほかに書ける項目は `src/content.config.ts` にあります。`sample: true` を付けたものは見本です。公開版には出ません。

## 公開する

2026-12-31 に公開しました。main に入れると、自動で本番に出ます。`PUBLISHED=false npm run build` にすると、検索結果に載らず、見本も入った版を手元で作れます。

## 依存パッケージを更新する

Dependabot が、毎週土曜に更新の PR を作ります。自動では main に入りません。乗っ取られた版がまざると、本番の鍵を読まれるおそれがあるためです。中身を見て、`check` が通っているものを、人が main に入れます。

## サーバーで動く所

ページは、ビルドのときに作った HTML をそのまま返します。サーバーで動くのは `export const prerender = false` を書いた所だけで、Vercel の関数になります。

### 書く画面

書く画面（`/write/`）は、GitHub でログインした持ち主だけが使えます。次の環境変数が要ります。Vercel の Production にだけ置きます。

| 名前                   | 中身                                                          |
| ---------------------- | ------------------------------------------------------------- |
| `GITHUB_CLIENT_ID`     | GitHub App の Client ID                                       |
| `GITHUB_CLIENT_SECRET` | GitHub App の Client secret                                   |
| `SESSION_SECRET`       | Cookie に封をする合言葉。`openssl rand -hex 32` で作る        |
| `GITHUB_PRIVATE_KEY`   | GitHub App の秘密鍵（.pem）。なければ、書けるが公開はできない |

GitHub App は、このリポジトリだけに入れます。許可は Contents の読み書きだけです。

書けるのは、記事、お気に入り、写真です。次の順に公開されます。

1. 下書きは、書いている端末の中（localStorage、写真の画像は IndexedDB）にだけあります。
2. 「公開する」を押すと、サーバーがコミットを1つ作り、`post/` で始まるブランチに置きます。
3. CI の `check` が通ると、`publish-post` が main に入れて、ブランチを消します。落ちたときも、ブランチは消します。
4. Vercel が main を公開します。書く画面は、それまで10秒ごとに様子を聞きます。

「とくに好きなもの」は4つまでで、サーバーが数えます。Markdown を直に足したときは、数えません。

写真は、端末の中で小さくしてから送ります。このとき、撮影場所などの情報は消えます。サーバーも、情報の残った写真は受け取りません。1回に出せるのは、写真のページでも記事の中でも8枚までです。

記事の内容で公開が止まらないように、検査は記事の本文を調べません。サイトの中へのリンクが切れていないかは、自分で確かめます。

書く画面からの書き込みをすぐに止めるには、GitHub App をリポジトリから外します。

端末をなくしたときは、`SESSION_SECRET` を変えて、デプロイし直します。変えるだけでは効きません。デプロイが終わると、すべての端末がログアウトします。

## 部品

部品は `src/sigureni/` にあります。`npm run dev` のあと、http://localhost:4321/sigureni で見本を見られます。
