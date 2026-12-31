import { expect, test } from './test';

test('書く画面は、どこにも控えを残さず、検索結果にも載せない', async ({
  request,
}) => {
  const response = await request.get('/write/');
  expect(response.status()).toBe(200);
  expect(response.headers()['cache-control']).toBe('private, no-store');
  expect(response.headers()['content-security-policy']).toBe(
    "frame-ancestors 'none'",
  );
  expect(await response.text()).toContain(
    '<meta name="robots" content="noindex">',
  );
});

test('種類ごとの書く画面は、ログインしていなければ、入り口に送る', async ({
  request,
}) => {
  for (const path of ['/write/blog/', '/write/favorites/']) {
    const response = await request.get(path, { maxRedirects: 0 });
    expect(response.status(), path).toBe(302);
    expect(response.headers().location, path).toBe('/write/');
    expect(await response.text(), path).not.toContain('<textarea');
  }
});

test('画像を縮め直す入り口は、閉じている', async ({ page, request }) => {
  await page.goto('/photo/');
  const src = await page.locator('main img').first().getAttribute('src');
  const query = new URLSearchParams({ href: src!, w: '4000', f: 'png' });
  expect((await request.get(src!)).status()).toBe(200);
  expect((await request.get(`/_image?${query}`)).status()).toBe(404);
});

test('ないページは、見つからない画面になる', async ({ page }) => {
  expect((await page.goto('/nai/'))!.status()).toBe(404);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'ページが見つかりません',
  );
});
