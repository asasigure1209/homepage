import { giveSession } from './session';
import { expect, photoCount, test } from './test';

const privately = {
  'cache-control': 'private, no-store',
  'content-security-policy': "frame-ancestors 'none'",
};

const rooms = ['/write/blog/', '/write/favorites/', '/write/photo/'];

test('書く画面は、どこにも控えを残さず、検索結果にも載せない', async ({
  request,
}) => {
  const response = await request.get('/write/');
  expect(response.status()).toBe(200);
  expect(response.headers()).toMatchObject(privately);
  expect(await response.text()).toContain(
    '<meta name="robots" content="noindex">',
  );
});

test('種類ごとの書く画面は、本人だけに出し、ほかの人は入り口に送る', async ({
  page,
}) => {
  const { request } = page;
  for (const path of rooms) {
    const response = await request.get(path, { maxRedirects: 0 });
    expect(response.status(), path).toBe(302);
    expect(response.headers(), path).toMatchObject({
      ...privately,
      location: '/write/',
    });
    expect(await response.text(), path).toBe('');
  }
  await giveSession(page);
  for (const path of rooms) {
    const response = await request.get(path);
    expect(response.headers(), path).toMatchObject(privately);
    const html = await response.text();
    expect(html, path).toContain('<textarea');
    expect(html, path).toContain('<meta name="robots" content="noindex">');
  }
});

test('画像を縮め直す入り口は、閉じている', async ({ page, request }) => {
  test.skip(!photoCount, '写真がない');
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
