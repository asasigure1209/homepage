import { test as base } from '@playwright/test';

export { expect } from '@playwright/test';

// 書体の読み込みを止めて、外の通信に左右されないようにする
export const test = base.extend({
  context: async ({ context }, use) => {
    await context.route(/^https:\/\/fonts\.(googleapis|gstatic)\.com\//, (r) =>
      r.abort(),
    );
    await use(context);
  },
});
