import { test as base } from '@playwright/test';
import { globSync } from 'node:fs';

export { expect } from '@playwright/test';

/** 記事もお気に入りも、書く画面からすべて消せる */
const has = (section: string) =>
  globSync(`.vercel/output/static/${section}/*/index.html`).length > 0;
export const hasPosts = has('blog');
export const hasFavorites = has('favorites');

// 書体の読み込みを止めて、外の通信に左右されないようにする
export const test = base.extend({
  context: async ({ context }, use) => {
    await context.route(/^https:\/\/fonts\.(googleapis|gstatic)\.com\//, (r) =>
      r.abort(),
    );
    await use(context);
  },
});
