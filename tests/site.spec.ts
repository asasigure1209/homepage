import { expect, hasFavorites, hasPosts, photoCount, test } from './test';

test('入り口からブログの記事を開き、一覧に戻れる', async ({ page }) => {
  test.skip(!hasPosts, '記事が1つもない');
  await page.goto('/');
  await page
    .getByRole('list', { name: 'サイトの入り口' })
    .getByRole('link', { name: 'ブログ' })
    .click();
  await expect(page).toHaveURL('/blog/');

  const newest = page.locator('#posts').getByRole('link').first();
  const title = await newest.getByRole('heading').innerText();
  await newest.click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);

  await page.getByRole('link', { name: '記事の一覧に戻る' }).click();
  await expect(page).toHaveURL('/blog/');
});

test('狭い画面では、三本線のメニューに今いるページが示される', async ({
  page,
}) => {
  test.skip(!hasFavorites, 'お気に入りが1つもない');
  await page.setViewportSize({ width: 719, height: 800 });
  await page.goto('/favorites/');
  await expect(page.getByRole('banner').getByRole('switch')).toBeHidden();
  await page.getByRole('button', { name: 'メニュー', exact: true }).click();
  await expect(page.locator('#site-menu [aria-current="page"]')).toHaveText(
    'お気に入り',
  );
});

test('広い画面では、行き先と明るさの切り替えが三本線なしで並ぶ', async ({
  page,
}) => {
  test.skip(!hasFavorites || !photoCount, 'お気に入りか写真がない');
  await page.setViewportSize({ width: 744, height: 1133 });
  await page.goto('/favorites/');
  await expect(
    page.getByRole('button', { name: 'メニュー', exact: true }),
  ).toBeHidden();

  const links = page.getByRole('navigation', { name: 'サイトの行き先' });
  await expect(links.locator('[aria-current="page"]')).toHaveText('お気に入り');

  const theme = page
    .getByRole('banner')
    .getByRole('switch', { name: 'ダークモード' });
  await expect(theme).not.toContainText('ダークモード');
  const dark = (await theme.getAttribute('aria-checked')) === 'true';
  await theme.click();
  await expect(theme).toBeChecked({ checked: !dark });

  await links.getByRole('link', { name: '写真' }).click();
  await expect(page).toHaveURL('/photo/');
});

test.describe('動きを減らす設定でないとき', () => {
  test.use({ contextOptions: { reducedMotion: 'no-preference' } });

  test('ページを移ると、動きを挟まずにすぐ表示される', async ({ page }) => {
    test.skip(!photoCount, '写真がない');
    await page.addInitScript(() => {
      const moved = () => (document.documentElement.dataset.moved = 'yes');
      addEventListener('pagereveal', (event) => {
        if (event.viewTransition) moved();
      });
      document.addEventListener('animationstart', moved);
      document.addEventListener('transitionrun', moved);
    });
    await page.goto('/favorites/');
    for (const path of ['/', '/photo/']) {
      await page.locator(`a[href="${path}"]:visible`).first().click();
      await expect(page).toHaveURL(path);
      await page.waitForLoadState('load');
      // 動きがあれば、次の数コマのうちに始まる
      await page.waitForTimeout(200);
      await expect(page.locator('html')).not.toHaveAttribute('data-moved');
    }
  });
});

test('写真を開き、矢印キーで次の写真に移って戻れる', async ({ page }) => {
  test.skip(photoCount < 2, '写真が2枚ない');
  await page.goto('/photo/');
  await page.getByRole('main').getByRole('link').first().click();
  const title = page.getByRole('heading', { level: 1 });
  // 題名が出ても、矢印キーが効くのは読み込みが終わってから
  await expect(title).not.toHaveText('写真');
  await page.waitForLoadState('load');
  const first = await title.innerText();

  await page.keyboard.press('ArrowRight');
  await expect(title).not.toHaveText(first);
  await page.waitForLoadState('load');
  await page.keyboard.press('ArrowLeft');
  await expect(title).toHaveText(first);

  await page.getByRole('link', { name: '一覧に戻る' }).click();
  await expect(page).toHaveURL('/photo/');
});
