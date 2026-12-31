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
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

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
