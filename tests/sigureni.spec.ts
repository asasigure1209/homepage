import type { Page } from '@playwright/test';
import { expect, test } from './test';

const SCRIPT_LIMIT = 5_000;

const shownTheme = (page: Page) =>
  page.evaluate(() => getComputedStyle(document.documentElement).colorScheme);

const opposite = (theme: string) => (theme === 'dark' ? 'light' : 'dark');

test.describe('明るさの切り替え', () => {
  test('選んだ明るさを覚え、端末と同じに戻すとまた端末に従う', async ({
    page,
  }) => {
    await page.goto('/sigureni/');
    const themeSwitch = page.getByRole('main').getByRole('switch');
    const device = await shownTheme(page);
    const chosen = opposite(device);
    await expect(themeSwitch).toBeChecked({ checked: device === 'dark' });

    await themeSwitch.click();
    expect(await shownTheme(page)).toBe(chosen);
    await expect(themeSwitch).toBeChecked({ checked: chosen === 'dark' });

    await page.reload();
    expect(await shownTheme(page)).toBe(chosen);
    await expect(themeSwitch).toBeChecked({ checked: chosen === 'dark' });

    await themeSwitch.click();
    expect(await shownTheme(page)).toBe(device);
    await page.emulateMedia({
      colorScheme: chosen === 'dark' ? 'dark' : 'light',
    });
    await expect.poll(() => shownTheme(page)).toBe(chosen);
    await expect(themeSwitch).toBeChecked({ checked: chosen === 'dark' });
  });

  test('保存を禁じた端末でも切り替わる', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        get() {
          throw new DOMException('denied', 'SecurityError');
        },
      });
    });
    await page.goto('/sigureni/');
    const before = await shownTheme(page);
    await page.getByRole('main').getByRole('switch').click();
    expect(await shownTheme(page)).toBe(opposite(before));
  });
});

test.describe('メニュー', () => {
  test('押すと画面の中に開き、Escape で閉じてボタンに戻る', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('/sigureni/');
    const button = page.getByRole('button', { name: 'メニュー', exact: true });
    const link = page
      .getByRole('navigation', { name: 'メニュー', exact: true })
      .getByRole('link', { name: 'ブログ' });
    await expect(link).toBeHidden();

    await button.click();
    await expect(link).toBeInViewport({ ratio: 1 });

    await page.keyboard.press('Tab');
    await expect(link).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(link).toBeHidden();
    await expect(button).toBeFocused();
  });

  test('左端に置いても画面の中に開き、外を押すと閉じる', async ({ page }) => {
    await page.goto('/sigureni/');
    await page.getByRole('button', { name: 'メニューの見本' }).click();
    const link = page
      .getByRole('navigation', { name: 'メニューの見本' })
      .getByRole('link', { name: '一覧' });
    await expect(link).toBeInViewport({ ratio: 1 });

    await page.mouse.click(2, 2);
    await expect(link).toBeHidden();
  });
});

test('分類で絞り込み、すべてに戻せる', async ({ page }) => {
  await page.goto('/sigureni/');
  const filter = page.getByRole('group', { name: '分類で絞り込む' });
  const rows = page.locator('#filtered').getByRole('listitem');
  await expect(rows).toHaveCount(4);

  const tools = filter.getByRole('button', { name: '道具' });
  await tools.click();
  await expect(rows).toHaveText([/軽い折りたたみ傘/, /雨の日のレコード/]);
  await expect(tools).toHaveAttribute('aria-pressed', 'true');

  await filter.getByRole('button', { name: 'すべて' }).click();
  await expect(rows).toHaveCount(4);
  await expect(tools).toHaveAttribute('aria-pressed', 'false');
});

test(`ブラウザに送るスクリプトは ${SCRIPT_LIMIT} バイトまで`, async ({
  page,
}) => {
  const files: Promise<Buffer>[] = [];
  page.on('response', (response) => {
    if (response.request().resourceType() === 'script') {
      files.push(response.body());
    }
  });
  await page.goto('/sigureni/', { waitUntil: 'networkidle' });
  const inline = await page
    .locator('script:not([src])')
    .evaluateAll((scripts) => scripts.map((s) => s.textContent).join(''));

  const sizes = (await Promise.all(files)).map((body) => body.length);
  const total = sizes.reduce((a, b) => a + b, Buffer.byteLength(inline));
  expect(total).toBeGreaterThan(0);
  expect(total).toBeLessThanOrEqual(SCRIPT_LIMIT);
});
