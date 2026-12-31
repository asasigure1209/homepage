import AxeBuilder from '@axe-core/playwright';
import { expect, test } from './test';
import { globSync } from 'node:fs';

// ビルドしてできた全ページを調べる。ページを足しても、ここに書き足さなくてよい
const pages = globSync('**/*.html', { cwd: '.vercel/output/static' }).map(
  (file) => '/' + file.replace(/(index)?\.html$/, ''),
);

// 開くたびにサーバーで作るページは、ファイルにならない
pages.push('/write/');

test('調べるページがある', () => {
  expect(pages).toContain('/');
});

for (const path of pages) {
  test(`${path} が崩れずに開く`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));

    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();

    // 記事の本文は、書いた人のもの。書いてあることで公開を止めないように、除いて調べる。
    // 本文の見た目は、write.spec.ts が決まった原稿で調べる
    await page
      .locator('article > :not(header, footer)')
      .evaluateAll((parts) => parts.forEach((part) => part.remove()));

    const overflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    );
    expect(overflow, '横にはみ出している幅').toBeLessThanOrEqual(0);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    expect(errors).toEqual([]);
  });
}
