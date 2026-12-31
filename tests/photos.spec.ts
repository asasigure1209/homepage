import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import sharp from 'sharp';
import { checkPicture } from '../src/server/picture';
import { emptyFields, type Fields, type Post } from '../src/write/post';
import { phonePhoto } from './pictures';
import { giveSession } from './session';
import { expect, test } from './test';

// 写真を書く画面の動き。GitHub の代わりに、決めた返事を返す

const published: Post = {
  id: 'pond',
  version: 'p1',
  fields: { ...emptyFields, title: '池', body: '風のない日。', slug: 'pond' },
};

interface Asked {
  method: string;
  body: { fields?: Fields; base?: unknown };
}

async function open(page: Page, hash = '') {
  const server = {
    posts: [published],
    refusal: '',
    progress: 'checking',
    asked: [] as Asked[],
    /** まとめて送った写真 */
    sent: [] as { fields: Fields; picture: Buffer }[][],
  };
  const context = page.context();
  await giveSession(page);
  await context.route(/\/api\/posts(\?|$)/, async (route) => {
    const method = route.request().method();
    if (method === 'GET') return route.fulfill({ json: server.posts });
    server.asked.push({ method, body: route.request().postDataJSON() });
    return route.fulfill({ json: { id: 'pond', commit: 'b'.repeat(40) } });
  });
  await context.route('**/api/photos', async (route) => {
    const request = route.request();
    const form = await new Response(new Uint8Array(request.postDataBuffer()!), {
      headers: { 'content-type': request.headers()['content-type'] },
    }).formData();
    const pictures = form.getAll('picture') as File[];
    const set = await Promise.all(
      form.getAll('fields').map(async (text, index) => ({
        fields: JSON.parse(String(text)),
        picture: Buffer.from(await pictures[index].arrayBuffer()),
      })),
    );
    server.sent.push(set);
    if (server.refusal) {
      return route.fulfill({ status: 409, json: { refusal: server.refusal } });
    }
    const json = set.map((_, index) => ({
      id: `new-${index}`,
      commit: 'a'.repeat(40),
    }));
    return route.fulfill({ json });
  });
  await context.route('**/api/posts/progress?*', (route) =>
    route.fulfill({ json: { progress: server.progress } }),
  );
  await context.route('**/photo/pictures.json', (route) =>
    route.fulfill({
      json: {
        pond: {
          small: '/pond.jpg',
          large: '/pond.jpg',
          width: 800,
          height: 1200,
        },
      },
    }),
  );
  const tall = await phonePhoto({ width: 800, height: 1200 });
  await context.route('**/pond.jpg', (route) =>
    route.fulfill({ body: tall, contentType: 'image/jpeg' }),
  );
  await page.goto(`/write/photo/${hash}`);
  await expect(page.locator('#posts-state')).toBeHidden();
  return server;
}

const press = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true }).click();
const more = async (page: Page, name: string) => {
  await press(page, 'そのほかの操作');
  await press(page, name);
};
const isWide = (page: Page) => page.viewportSize()!.width >= 900;
/** 狭い画面では、書く所と見た目の確認を切り替える */
const toLook = (page: Page) =>
  isWide(page) ? undefined : press(page, '見た目の確認');
const cards = (page: Page) => page.locator('#cards > section');
const title = (page: Page, index = 0) =>
  cards(page).nth(index).getByLabel('題名', { exact: true });

/** 書く所の写真が、つぶれも伸びもしていないか */
const keepsRatio = async (page: Page) => {
  for (const image of await cards(page).locator('img').all()) {
    const { shown, real, height } = await image.evaluate(
      async (img: HTMLImageElement) => {
        await img.decode();
        return {
          shown: img.clientWidth / img.clientHeight,
          real: img.naturalWidth / img.naturalHeight,
          height: img.clientHeight / innerHeight,
        };
      },
    );
    expect(Math.abs(shown / real - 1)).toBeLessThan(0.02);
    expect(height).toBeLessThan(0.4);
  }
};

const jpeg = (name: string, buffer: Buffer) => ({
  name,
  mimeType: 'image/jpeg',
  buffer,
});
/** 写真を選ぶ画面で、files を選ぶ */
async function choose(
  page: Page,
  files: { name: string; mimeType: string; buffer: Buffer }[],
) {
  const choosing = page.waitForEvent('filechooser');
  await press(page, '写真を足す');
  await (await choosing).setFiles(files);
}
const small = (color?: string) => phonePhoto({ width: 90, height: 60, color });

const fits = async (page: Page) => {
  const over = await page.evaluate(
    () => document.documentElement.scrollWidth - innerWidth,
  );
  expect(over).toBeLessThanOrEqual(0);
  const axe = new AxeBuilder({ page }).exclude('#preview');
  expect((await axe.analyze()).violations).toEqual([]);
};

test('写真をまとめて足し、題名を付けて、1回で公開できる', async ({ page }) => {
  const server = await open(page);
  await fits(page);
  await choose(page, [
    // スマホを縦にして撮ったもの
    jpeg('1.jpg', await phonePhoto({ orientation: 6 })),
    jpeg('2.jpg', await phonePhoto({ taken: '0000:00:00 00:00:00' })),
  ]);
  await expect(cards(page)).toHaveCount(2);
  await expect(cards(page).nth(0).getByLabel('撮影日')).toHaveValue(
    '2026-06-14',
  );
  await expect(cards(page).nth(1).getByLabel('撮影日')).toHaveValue('');
  await keepsRatio(page);
  await fits(page);

  await toLook(page);
  await press(page, '2枚を公開する');
  await expect(page.getByRole('alert')).toContainText('題名がまだありません');
  await expect(title(page)).toBeFocused();
  await title(page).fill('海');
  await cards(page).nth(0).getByLabel('ひとこと').fill('波の音。');
  await title(page, 1).fill('山');
  await cards(page).nth(1).getByText('読み上げ用の説明と、URL').click();
  await cards(page).nth(1).getByLabel('写っているもの').fill('雪の山');
  await cards(page).nth(1).getByLabel('URLの名前').fill('Snowy Mountain!');
  await fits(page);

  await toLook(page);
  const look = page.frameLocator('#preview').locator('figure');
  await expect(look).toHaveCount(2);
  await expect(look.nth(0)).toContainText('海');
  await expect(look.nth(0)).toContainText('2026年6月14日');
  await expect(look.nth(1).getByRole('img', { name: '雪の山' })).toBeVisible();
  const widths = await look
    .locator('img')
    .evaluateAll((images) =>
      (images as HTMLImageElement[]).map(({ naturalWidth }) => naturalWidth),
    );
  expect(widths).toEqual([1280, 1920]);
  await expect(page.getByText('車のナンバー')).toBeVisible();
  await fits(page);

  await press(page, '2枚を公開する');
  await expect(page.locator('#sent').getByRole('listitem')).toHaveCount(2);
  await expect(page.locator('#sent')).toContainText('検査しています');
  await expect(page.locator('#drafts')).toBeHidden();
  expect(server.sent).toHaveLength(1);
  const [set] = server.sent;
  expect(set.map(({ fields }) => fields)).toEqual([
    { ...emptyFields, title: '海', body: '波の音。', date: '2026-06-14' },
    { ...emptyFields, title: '山', alt: '雪の山', slug: 'snowy-mountain' },
  ]);
  // 向きはそのまま、小さくなり、撮影情報は消えている
  const sizes = [];
  for (const { picture } of set) {
    expect(checkPicture(new Uint8Array(picture))?.extension).toBe('webp');
    const { width, height, exif } = await sharp(picture).metadata();
    expect(exif).toBeUndefined();
    sizes.push([width, height]);
  }
  expect(sizes).toEqual([
    [1280, 1920],
    [1920, 1280],
  ]);

  server.progress = 'live';
  await page.reload();
  await expect(page.locator('#news')).toContainText(
    '「海」ほか1件を公開しました',
  );
  await expect(page.getByRole('link', { name: '写真を見る' })).toHaveAttribute(
    'href',
    '/photo/',
  );
  await expect(page.locator('#sent')).toBeHidden();
  await fits(page);
});

test('足した写真は端末に残り、開き直しても続きから書け、1枚だけ外せる', async ({
  page,
}) => {
  await open(page);
  await choose(page, [
    jpeg('1.jpg', await small()),
    jpeg('2.jpg', await small('#c65')),
  ]);
  await title(page, 1).fill('夕焼け');
  await expect(page.getByText('保存しました')).toBeVisible();
  await page.reload();
  await expect(title(page, 1)).toHaveValue('夕焼け');
  await expect(cards(page).locator('img')).toHaveCount(2);

  await press(page, '戻る');
  const row = page.locator('#drafts').getByRole('link');
  await expect(row).toHaveCount(1);
  await expect(row).toContainText('まだ出していない写真 2枚');
  await expect(row).toContainText('夕焼け');
  await fits(page);

  // 足すと、前のものと一緒になる
  await choose(page, [jpeg('3.jpg', await small())]);
  await expect(cards(page)).toHaveCount(3);
  await expect(title(page, 1)).toHaveValue('夕焼け');
  // 何も書いていないものは、すぐ外れる
  await cards(page).nth(0).getByRole('button', { name: '外す' }).click();
  await expect(cards(page)).toHaveCount(2);
  await cards(page).nth(0).getByRole('button', { name: '外す' }).click();
  await press(page, 'やめる');
  await expect(title(page)).toHaveValue('夕焼け');
  await cards(page).nth(0).getByRole('button', { name: '外す' }).click();
  await press(page, '外す');
  await expect(cards(page)).toHaveCount(1);
  await more(page, '下書きを捨てる');
  await press(page, '捨てる');
  await expect(page.locator('#posts')).toContainText('池');
  await page.reload();
  await expect(page.locator('#posts')).toContainText('池');
  await expect(page.locator('#drafts')).toBeHidden();
});

test('開けない写真と、多すぎる写真は、ほかを足したうえで知らせる', async ({
  page,
}) => {
  await open(page);
  const broken = jpeg('IMG_1.HEIC', Buffer.from('ftypheic'));
  await choose(page, [broken]);
  await expect(page.locator('#news')).toContainText('IMG_1.HEIC を開けません');
  await fits(page);
  const photo = await small();
  await choose(page, [
    broken,
    ...Array.from({ length: 9 }, (_, i) => jpeg(`${i}.jpg`, photo)),
  ]);
  await expect(cards(page)).toHaveCount(7);
  const alert = page.getByRole('alert');
  await expect(alert).toContainText('IMG_1.HEIC を開けません');
  await expect(alert).toContainText('2枚は足していません');
});

test('長い題名や、タグのような文字でも崩れない', async ({ page }) => {
  await open(page);
  await choose(page, [jpeg('1.jpg', await small())]);
  const nasty = '<img src=x onerror=top.hacked=1>';
  await title(page).fill(nasty + 'x'.repeat(120 - nasty.length));
  await cards(page)
    .getByLabel('ひとこと')
    .fill(`${'y'.repeat(300)}\ndata-photo="0"`);
  await toLook(page);
  const look = page.frameLocator('#preview');
  await expect(look.locator('figure')).toContainText('data-photo="0"');
  await expect(look.locator('img')).toHaveCount(1);
  const over = await look
    .locator('html')
    .evaluate((html) => html.scrollWidth - html.clientWidth);
  expect(over).toBeLessThanOrEqual(0);
  expect(await page.evaluate(() => 'hacked' in window)).toBe(false);
  await page.goto('/write/photo/');
  await expect(page.locator('#drafts')).toContainText('まだ出していない');
  await fits(page);
});

test('公開できなかったら、写真も書いたものも下書きに戻る', async ({ page }) => {
  const server = await open(page);
  await choose(page, [
    jpeg('1.jpg', await small()),
    jpeg('2.jpg', await small()),
  ]);
  await title(page).fill('海');
  await title(page, 1).fill('山');
  await toLook(page);
  server.refusal = 'busy';
  await press(page, '2枚を公開する');
  await expect(page.getByRole('alert')).toContainText('ひとつ前の公開');
  server.refusal = '';
  await press(page, '2枚を公開する');
  await expect(page.locator('#sent')).toContainText('海');
  server.progress = 'failed';
  await page.reload();
  await expect(page.locator('#news')).toContainText(
    '「海」ほか1件を公開できませんでした',
  );
  await page.locator('#drafts').getByRole('link').click();
  await expect(title(page, 1)).toHaveValue('山');
  await expect(cards(page).locator('img')).toHaveCount(2);
});

test('公開した写真を、直して消せる', async ({ page }) => {
  const server = await open(page, '#post-pond');
  await expect(title(page)).toHaveValue('池');
  await keepsRatio(page);
  await expect(cards(page).getByLabel('URLの名前')).toBeHidden();
  await expect(page.getByRole('button', { name: '写真を足す' })).toBeHidden();
  await cards(page).getByLabel('撮影日').fill('2025-05-05');
  // 直しかけを開き直しても、画像が出る
  await expect(page.getByText('保存しました')).toBeVisible();
  await page.reload();
  await expect(cards(page).getByLabel('撮影日')).toHaveValue('2025-05-05');
  await expect(cards(page).locator('img')).toBeVisible();
  await keepsRatio(page);
  await toLook(page);
  await expect(page.getByText('車のナンバー')).toBeHidden();
  await expect(page.frameLocator('#preview').locator('figure')).toContainText(
    '2025年5月5日',
  );
  await expect(page.frameLocator('#preview').locator('img')).toHaveAttribute(
    'src',
    '/pond.jpg',
  );
  await fits(page);
  await press(page, '変更を公開する');
  await expect(page.locator('#sent')).toContainText('池');
  const base = { id: 'pond', version: 'p1' };
  expect(server.asked).toEqual([
    {
      method: 'POST',
      body: {
        section: 'photo',
        fields: { ...published.fields, date: '2025-05-05' },
        base,
      },
    },
  ]);

  server.progress = 'live';
  await page.reload();
  await expect(page.locator('#news')).toContainText('公開しました');
  await page.locator('#posts').getByRole('link', { name: '池' }).click();
  await more(page, '写真を削除する');
  await press(page, '削除する');
  await expect(page.locator('#sent')).toContainText('サイトから消しています');
  expect(server.asked[1]).toEqual({
    method: 'DELETE',
    body: { section: 'photo', base },
  });
});

test('たまりすぎたら、8枚ずつ出す', async ({ page }) => {
  const server = await open(page);
  const photo = await small();
  const many = (count: number, name: string) =>
    Array.from({ length: count }, (_, i) => jpeg(`${name}${i}.jpg`, photo));
  const fillAll = async (name: string) => {
    for (let i = 0; i < (await cards(page).count()); i++) {
      await title(page, i).fill(`${name}${i}`);
    }
  };
  await choose(page, many(8, 'a'));
  await expect(cards(page)).toHaveCount(8);
  await fillAll('先');
  await toLook(page);
  await press(page, '8枚を公開する');
  await expect(page.locator('#sent').getByRole('listitem')).toHaveCount(8);
  await choose(page, many(2, 'b'));
  await expect(cards(page)).toHaveCount(2);
  await fillAll('後');
  server.progress = 'failed';
  await page.goto('/write/photo/');
  await expect(page.locator('#drafts')).toContainText('10枚');

  await choose(page, many(1, 'c'));
  await expect(page.locator('#news')).toContainText('1枚は足していません');
  await page.locator('#drafts').getByRole('link').click();
  await expect(cards(page)).toHaveCount(8);
  await toLook(page);
  server.progress = 'checking';
  await press(page, '8枚を公開する');
  await expect(page.locator('#drafts')).toContainText('2枚');
  expect(server.sent.map((set) => set.length)).toEqual([8, 8]);
});

test('重なった URL の名前は、その写真を開いて知らせる', async ({ page }) => {
  await open(page);
  await choose(page, [
    jpeg('1.jpg', await small()),
    jpeg('2.jpg', await small()),
  ]);
  await title(page).fill('海');
  await title(page, 1).fill('山');
  const details = cards(page).nth(1).getByText('読み上げ用の説明と、URL');
  const slug = cards(page).nth(1).getByLabel('URLの名前');
  await details.click();
  await slug.fill('pond');
  await details.click();
  await expect(slug).toBeHidden();
  await toLook(page);
  await press(page, '2枚を公開する');
  await expect(page.getByRole('alert')).toContainText('「pond」は');
  await expect(slug).toBeFocused();
});

test('端末の空きが足りなければ、足したときに知らせる', async ({ page }) => {
  await open(page);
  const session = await page.context().newCDPSession(page);
  await session.send('Storage.overrideQuotaForOrigin', {
    origin: new URL(page.url()).origin,
    quotaSize: 1000,
  });
  await choose(page, [jpeg('1.jpg', await phonePhoto())]);
  await expect(page.getByRole('alert')).toContainText('保存できません');
  await expect(cards(page).locator('img')).toBeVisible();
});

test('細かい写真も、送れる容量に収める', async ({ page }) => {
  const server = await open(page);
  const noise = await sharp({
    create: {
      width: 1920,
      height: 1920,
      channels: 3,
      noise: { type: 'gaussian', mean: 128, sigma: 60 },
      background: '#888',
    },
  })
    .jpeg({ quality: 90 })
    .toBuffer();
  await choose(page, [jpeg('noise.jpg', noise)]);
  await title(page).fill('砂');
  await toLook(page);
  await press(page, '公開する');
  await expect.poll(() => server.sent.length).toBe(1);
  const [[{ picture }]] = server.sent;
  expect(picture.length).toBeLessThanOrEqual(500_000);
});

test('WebP を作れないブラウザでは、JPEG にする', async ({ page }) => {
  // 描き直した JPEG に、撮影情報を付けるブラウザもある
  const photo = await phonePhoto({ width: 1920, height: 1280 });
  await page.addInitScript((noted) => {
    HTMLCanvasElement.prototype.toBlob = function (callback, type) {
      const bytes = Uint8Array.from(atob(noted), (c) => c.charCodeAt(0));
      const known = type === 'image/webp' ? 'image/png' : type;
      callback(new Blob([bytes], { type: known }));
    };
  }, photo.toString('base64'));
  const server = await open(page);
  await choose(page, [jpeg('1.jpg', await phonePhoto())]);
  await title(page).fill('海');
  await toLook(page);
  await press(page, '公開する');
  await expect.poll(() => server.sent.length).toBe(1);
  const picture = checkPicture(new Uint8Array(server.sent[0][0].picture));
  expect(picture?.extension).toBe('jpg');
});
