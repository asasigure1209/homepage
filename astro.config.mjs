import react from '@astrojs/react';
import vercel from '@astrojs/vercel';
import { defineConfig, envField } from 'astro/config';

// 画像はビルドのときに縮めておく。見る人の求めで縮め直す入り口（/_image）は使わないので、
// 本番では閉じる。npm run dev では、写真を出すのに使う
/** @type {import('astro').AstroIntegration} */
const noImageEndpoint = {
  name: 'no-image-endpoint',
  hooks: {
    'astro:config:setup': ({ command, updateConfig }) => {
      if (command !== 'build') return;
      updateConfig({
        image: { endpoint: { entrypoint: './src/no-image.ts' } },
      });
    },
  },
};

const secret = (rules = {}) =>
  envField.string({
    context: 'server',
    access: 'secret',
    optional: true,
    ...rules,
  });

export default defineConfig({
  site: 'https://asasigure.com',
  // ページはビルドのときに作る。サーバーで動くのは prerender = false を書いた所だけ
  adapter: vercel(),
  integrations: [react(), noImageEndpoint],
  env: {
    schema: {
      // 公開日に default を true にする。検索結果に載り、見本がすべて消える
      PUBLISHED: envField.boolean({
        context: 'server',
        access: 'public',
        default: false,
      }),
      // ログインの鍵。Vercel の環境変数（Production）だけに置く。なければログインを出さない
      GITHUB_CLIENT_ID: secret(),
      GITHUB_CLIENT_SECRET: secret(),
      SESSION_SECRET: secret({ min: 32 }),
    },
  },
  // コードの色を、明るさの切り替えに合わせる
  markdown: { shikiConfig: { theme: 'css-variables' } },
});
