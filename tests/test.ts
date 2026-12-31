import { test as base } from '@playwright/test';
import { globSync } from 'node:fs';

export { expect } from '@playwright/test';

/** 記事もお気に入りも写真も、書く画面からすべて消せる */
const count = (section: string) =>
  globSync(`.vercel/output/static/${section}/*/index.html`).length;
export const hasPosts = count('blog') > 0;
export const hasFavorites = count('favorites') > 0;
export const photoCount = count('photo');

// 書体の読み込みを止めて、外の通信に左右されないようにする
export const test = base.extend({
  context: async ({ context }, use) => {
    await context.route(/^https:\/\/fonts\.(googleapis|gstatic)\.com\//, (r) =>
      r.abort(),
    );
    await use(context);
  },
});
