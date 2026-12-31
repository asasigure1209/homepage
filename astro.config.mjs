import react from '@astrojs/react';
import vercel from '@astrojs/vercel';
import { defineConfig, envField } from 'astro/config';

export default defineConfig({
  site: 'https://asasigure.com',
  // ページはビルドのときに作る。サーバーで動くのは prerender = false を書いた所だけ
  adapter: vercel(),
  image: { endpoint: { entrypoint: './src/no-image.ts' } },
  integrations: [react()],
  env: {
    schema: {
      // 公開日に default を true にする。検索結果に載り、見本がすべて消える
      PUBLISHED: envField.boolean({
        context: 'server',
        access: 'public',
        default: false,
      }),
    },
  },
  // コードの色を、明るさの切り替えに合わせる
  markdown: { shikiConfig: { theme: 'css-variables' } },
});
