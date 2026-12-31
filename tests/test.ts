import { test as base } from '@playwright/test';
import { globSync } from 'node:fs';

export { expect } from '@playwright/test';

/** 記事は、書く画面からすべて消せる */
export const hasPosts =
  globSync('.vercel/output/static/blog/*/index.html').length > 0;

// 書体の読み込みを止めて、外の通信に左右されないようにする
export const test = base.extend({
  context: async ({ context }, use) => {
    await context.route(/^https:\/\/fonts\.(googleapis|gstatic)\.com\//, (r) =>
      r.abort(),
    );
    await use(context);
  },
});
