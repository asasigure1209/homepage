# homepage

[asasigure.com](https://asasigure.com) のソースです。Astro で作り、部品は React で書きます。

## 使い方

Node.js 22 で動きます。

```sh
npm ci
npm run dev      # http://localhost:4321
npm run check    # CI と同じ検査をまとめて実行
npm run format   # 書き方をそろえる
```

`npm test` は、ビルドした全ページをブラウザで開いて調べます。はじめに `npx playwright install chromium` が要ります。

写真を足したら、`npm run photos:clean` で撮影場所などの情報を消してからコミットします。

部品は `src/sigureni/` にあります。`npm run dev` のあと、http://localhost:4321/sigureni で見本を見られます。
