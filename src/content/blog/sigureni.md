---
title: デザインシステム「sigureni」を作った話
date: 2027-01-01
kind: デザイン
description: 自分用に「sigureni（しぐれ煮）」というデザインシステムを作りました。このサイトもそれを使って作っています。
art: sigureni
---

<svg viewBox="-480 0 960 288" width="100%" aria-hidden="true">
  <clipPath id="picture"><rect width="480" height="288" rx="21" /></clipPath>
  <text x="-486" y="172" fill="var(--ink)" style="font: 500 104px var(--font-maru)">sigureni</text>
  <g clip-path="url(#picture)">
    <rect width="288" height="192" fill="var(--art-sky)" />
    <rect x="288" width="192" height="192" fill="var(--art-dawn)" />
    <path class="sig-day" d="M288 192a48 48 0 0 1 96 0z" fill="var(--art-sun)" />
    <path class="sig-night" d="M288 192a48 48 0 0 1 96 0z" fill="var(--art-moon)" />
    <rect y="192" width="384" height="96" fill="var(--art-sky-deep)" />
    <rect x="384" y="192" width="96" height="96" fill="var(--accent)" />
    <g fill="var(--art-cloud)">
      <rect x="48" y="56" width="192" height="48" rx="24" />
      <rect x="168" y="32" width="144" height="48" rx="24" />
      <path d="M84 128l-6 24M124 136l-6 24M164 128l-6 24M204 136l-6 24" stroke="var(--art-cloud)" stroke-width="8" stroke-linecap="round" />
    </g>
    <path d="M56 264a40 40 0 0 1 40-40a40 40 0 0 1-40 40z" fill="var(--art-coral)" />
    <path class="sig-day" d="M296 220h80M316 244h40" stroke="var(--art-sun)" stroke-width="8" stroke-linecap="round" />
    <path class="sig-night" d="M296 220h80M316 244h40" stroke="var(--art-moon)" stroke-width="8" stroke-linecap="round" />
  </g>
</svg>

自分用に「sigureni（しぐれ煮）」というデザインシステムを作りました。このサイトもそれを使って作っています。

デザインシステムっていうのは、色や文字、ボタンみたいな部品と、その使い方のルールをまとめたものです。

## なんで作ったか

AIにいろいろ作ってもらっていると、見た目が自分の好みに合わないことがあるんですよね。ブログとか、お気に入りのものを記録するページとか、作りたいものがいくつかあったので、デザインを統一したいなと思いました。

それならコンポーネントだけ作ればいいじゃん、という話でもあるんですが、Claudeにデザインシステムを作る機能があって、これなら知識がなくてもそれっぽいものが作れそうだなと思って、やってみました。

本当はデザインの基礎から学んで作りたいんですが、最初の取っかかりとしては良かったかなと思っています。

## 名前について

もともと「asasigure（朝時雨）」というニックネームを使っていて、これは語感が良かったので適当に決めた名前です。これがなんとなく「アサリのしぐれ煮」っぽいので、そこから取ってsigureniにしました。

## デザインのイメージ

朝時雨なので、雨がぽつぽつ降っている感じと、朝の明るい感じの両方を入れたいと思っていました。雨がやんで晴れてくるときの、明るい日差しみたいなイメージです。

フォントも、硬すぎない柔らかめのものにしています。

## 作ってみてどうだったか

良かったのは、最初にClaudeが出す2択を選んでいくだけで、デザインの好みを決められたところです。自分の好みがあいまいな状態でも、選んでいくうちにだんだん好みに寄っていきました。

ただ、細かいところは「ここを直して」とその都度お願いしていたので、結局ラリーは増えました。サイトに使ってみてから気づいたところもあって、たとえばこのあたりを直しています。

- PCやiPadは画面が広いのに、メニューが3本線のボタンにまとまっていた
- PCで見ると、記事の横幅が狭かった
- ページを移るときの動きで、画面がちらつくことがあった

実際に使って、困ったところを直していくラリーは必要だなと思いました。

とはいえ、サイトに使ってみたらちゃんと自分の好みに合ったものになったので、作って良かったです。
