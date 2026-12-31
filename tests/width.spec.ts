import { expect, test } from './test';

// ふだんの検査ではスクロールバーが隠れていて、横のずれに気づけない
test.use({
  launchOptions: {
    executablePath: process.env.CHROMIUM_PATH,
    ignoreDefaultArgs: ['--hide-scrollbars'],
  },
});

test('どのページも左右の端がそろい、移っても横にずれない', async ({ page }) => {
  // 入り口は縦に長く、ブログの一覧は画面に収まる高さにする
  await page.setViewportSize({ ...page.viewportSize()!, height: 1000 });
  const edges = async (path: string) => {
    await page.goto(path);
    return page.locator('main').evaluate((main) => {
      const { left, right } = main.getBoundingClientRect();
      const { scrollHeight, clientHeight } = document.documentElement;
      return { left, right, scrolls: scrollHeight > clientHeight };
    });
  };
  const top = await edges('/');
  const blog = await edges('/blog/');
  expect([top.scrolls, blog.scrolls]).toEqual([true, false]);

  for (const path of ['/blog/', '/favorites/', '/photo/', '/write/']) {
    const { left, right } = await edges(path);
    expect({ left, right }, path).toEqual({ left: top.left, right: top.right });
  }
});
