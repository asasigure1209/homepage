import react from '@astrojs/react';
import { defineConfig, envField } from 'astro/config';

export default defineConfig({
  site: 'https://asasigure.com',
  integrations: [react()],
  env: {
    schema: {
      // false にすると、検索結果に載らず、見本も出る
      PUBLISHED: envField.boolean({
        context: 'server',
        access: 'public',
        default: true,
      }),
    },
  },
  // コードの色を、明るさの切り替えに合わせる
  markdown: { shikiConfig: { theme: 'css-variables' } },
});
