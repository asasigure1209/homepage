import react from '@astrojs/react';
import vercel from '@astrojs/vercel';
import { defineConfig, envField } from 'astro/config';
import { processor, shikiConfig } from './src/markdown';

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
      // false にすると、検索結果に載らず、見本も出る
      PUBLISHED: envField.boolean({
        context: 'server',
        access: 'public',
        default: true,
      }),
      // ログインの鍵。Vercel の環境変数（Production）だけに置く。なければログインを出さない
      GITHUB_CLIENT_ID: secret(),
      GITHUB_CLIENT_SECRET: secret(),
      SESSION_SECRET: secret({ min: 32 }),
      // 記事を保存する鍵。なければ、書く画面は開けても公開はできない
      GITHUB_PRIVATE_KEY: secret(),
    },
  },
  markdown: { processor, shikiConfig },
});
