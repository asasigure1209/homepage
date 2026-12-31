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

写真の `date` は撮影日です。分からなければ、行ごと省けます。

ほかに書ける項目は `src/content.config.ts` にあります。`sample: true` を付けたものは見本です。公開版には出ません。

## 公開する

`astro.config.mjs` の `PUBLISHED` を `true` にすると、検索結果に載るようになり、見本がすべて消えます。公開版は `PUBLISHED=true npm run build` で先に確かめられます。

## サーバーで動く所

ページは、ビルドのときに作った HTML をそのまま返します。サーバーで動くのは `export const prerender = false` を書いた所だけで、Vercel の関数になります。

書く画面（`/write/`）は、GitHub でログインした持ち主だけが使えます。ログインには、次の環境変数が要ります。Vercel の Production にだけ置きます。そろっていなければ、ログインは出ません。

| 名前                   | 中身                                                   |
| ---------------------- | ------------------------------------------------------ |
| `GITHUB_CLIENT_ID`     | GitHub App の Client ID                                |
| `GITHUB_CLIENT_SECRET` | GitHub App の Client secret                            |
| `SESSION_SECRET`       | Cookie に封をする合言葉。`openssl rand -hex 32` で作る |

端末をなくしたときは、`SESSION_SECRET` を変えて、デプロイし直します。変えるだけでは効きません。デプロイが終わると、すべての端末がログアウトします。

## 部品

部品は `src/sigureni/` にあります。`npm run dev` のあと、http://localhost:4321/sigureni で見本を見られます。
