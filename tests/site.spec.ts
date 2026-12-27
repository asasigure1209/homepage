import { expect, test } from './test';

test('入り口からブログの記事を開き、一覧に戻れる', async ({ page }) => {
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

test('メニューに、今いるページが示される', async ({ page }) => {
  await page.goto('/favorites/');
  await page.getByRole('button', { name: 'メニュー', exact: true }).click();
  await expect(page.locator('#site-menu [aria-current="page"]')).toHaveText(
    'お気に入り',
  );
});

test.describe('動きを減らす設定でないとき', () => {
  test.use({ contextOptions: { reducedMotion: 'no-preference' } });

  test('ページを移ると、ゆっくり入れ替わる', async ({ page }) => {
    await page.addInitScript(() =>
      addEventListener('pagereveal', (event) => {
        document.documentElement.dataset.smooth = String(
          event.viewTransition !== null,
        );
      }),
    );
    await page.goto('/favorites/');
    await page.getByRole('link', { name: 'asasigure' }).click();
    await expect(page).toHaveURL('/');
    await expect(page.locator('html')).toHaveAttribute('data-smooth', 'true');
  });
});

test('写真を開き、矢印キーで次の写真に移って戻れる', async ({ page }) => {
  await page.goto('/photo/');
  await page.getByRole('main').getByRole('link').first().click();
  const title = page.getByRole('heading', { level: 1 });
  const first = await title.innerText();

  await page.keyboard.press('ArrowRight');
  await expect(title).not.toHaveText(first);
  await page.keyboard.press('ArrowLeft');
  await expect(title).toHaveText(first);

  await page.getByRole('link', { name: '一覧に戻る' }).click();
  await expect(page).toHaveURL('/photo/');
});
