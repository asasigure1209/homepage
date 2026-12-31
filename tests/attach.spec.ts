import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { checkPicture } from '../src/server/picture';
import {
  emptyFields,
  pictureName,
  type Fields,
  type Post,
} from '../src/write/post';
import { cleanPhoto, phonePhoto } from './pictures';
import { giveSession } from './session';
import { expect, test } from './test';

// 記事の本文に写真を入れる所の動き。GitHub の代わりに、決めた返事を返す

const old = 'photo-000000000000.webp';
const published: Post = {
  id: 'rain',
  version: 'v1',
  fields: {
    ...emptyFields,
    title: '雨の話',
    body: `雨が降りました。\n\n![傘](./${old} "赤い傘")`,
    kind: '暮らし',
    date: '2026-12-30',
    slug: 'rain',
  },
};

async function open(page: Page, hash = '') {
  const server = {
    posts: [published],
    refusal: '',
    progress: 'checking',
    /** 公開を頼まれたもの */
    sent: [] as { fields: Fields; pictures: Buffer[] }[],
  };
  const context = page.context();
  await giveSession(page);
  await context.route(/\/api\/posts(\?|$)/, async (route) => {
    const request = route.request();
    if (request.method() === 'GET') {
      return route.fulfill({ json: server.posts });
    }
    const type = request.headers()['content-type'];
    if (type.startsWith('multipart/')) {
      const bytes = new Uint8Array(request.postDataBuffer()!);
      const form = await new Response(bytes, {
        headers: { 'content-type': type },
      }).formData();
      const files = form.getAll('picture') as File[];
      server.sent.push({
        fields: JSON.parse(String(form.get('post'))).fields,
        pictures: await Promise.all(
          files.map(async (file) => Buffer.from(await file.arrayBuffer())),
        ),
      });
    } else {
      server.sent.push({ ...request.postDataJSON(), pictures: [] });
    }
    if (server.refusal) {
      return route.fulfill({ status: 409, json: { refusal: server.refusal } });
    }
    return route.fulfill({ json: { id: 'rain', commit: 'a'.repeat(40) } });
  });
  await context.route('**/api/posts/progress?*', (route) =>
    route.fulfill({ json: { progress: server.progress } }),
  );
  const image = { small: '/old.webp', large: '/old.webp' };
  await context.route('**/blog/pictures.json', (route) =>
    route.fulfill({ json: { [old]: { ...image, width: 60, height: 40 } } }),
  );
  const bytes = await cleanPhoto();
  await context.route('**/old.webp', (route) =>
    route.fulfill({ body: bytes, contentType: 'image/webp' }),
  );
  await page.goto(`/write/blog/${hash}`);
  await expect(page.locator('#posts-state')).toBeHidden();
  return server;
}

const press = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true }).click();
const isWide = (page: Page) => page.viewportSize()!.width >= 900;
/** 狭い画面では、書く所と見た目の確認を切り替える */
const toLook = (page: Page) =>
  isWide(page) ? undefined : press(page, '見た目の確認');
const toWrite = (page: Page) =>
  isWide(page) ? undefined : press(page, '戻る');
const body = (page: Page) => page.getByLabel('本文');
const dialog = (page: Page) => page.getByRole('dialog');
const look = (page: Page) => page.frameLocator('#preview').locator('article');

async function choose(page: Page, buffer: Buffer, name = '1.jpg') {
  const choosing = page.waitForEvent('filechooser');
  await press(page, '写真');
  await (await choosing).setFiles({ name, mimeType: 'image/jpeg', buffer });
}
const small = (color?: string) => phonePhoto({ width: 90, height: 60, color });
const add = async (page: Page, buffer: Buffer) => {
  await choose(page, buffer);
  await press(page, '本文に入れる');
  await expect(dialog(page)).toBeHidden();
};

const fits = async (page: Page) => {
  const over = await page.evaluate(
    () => document.documentElement.scrollWidth - innerWidth,
  );
  expect(over).toBeLessThanOrEqual(0);
  const axe = new AxeBuilder({ page }).exclude('#preview');
  expect((await axe.analyze()).violations).toEqual([]);
};

test('本文に写真を入れ、直して、公開できる', async ({ page }) => {
  const server = await open(page);
  await press(page, '新しい記事');
  await page.getByLabel('題名').fill('庭');
  await body(page).fill('水をやりました。');
  // スマホを縦にして撮ったもの
  await choose(page, await phonePhoto({ orientation: 6 }));
  await expect(
    dialog(page).getByRole('heading', { name: '写真を入れる' }),
  ).toBeVisible();
  const { shown, real } = await dialog(page)
    .locator('img')
    .evaluate(async (img: HTMLImageElement) => {
      await img.decode();
      return {
        shown: img.clientWidth / img.clientHeight,
        real: img.naturalWidth / img.naturalHeight,
      };
    });
  expect(Math.abs(shown / real - 1)).toBeLessThan(0.02);
  await expect(dialog(page)).toContainText('車のナンバー');
  // すぐ押せる所にあり、キーボードで隠れない
  await expect(
    page.getByRole('button', { name: '本文に入れる' }),
  ).toBeInViewport({ ratio: 1 });
  await expect(dialog(page).getByRole('textbox').first()).not.toBeFocused();
  await fits(page);
  await dialog(page).getByLabel('添え書き').fill('朝の"庭"');
  await press(page, '本文に入れる');

  // 写真の下で、続きを書ける
  await expect(body(page)).toBeFocused();
  await expect(body(page)).toHaveValue(/庭/);
  await page.keyboard.type('花が咲きました。');
  await expect(body(page)).toHaveValue(
    /^水をやりました。\n\n!\[\]\(\.\/photo-[0-9a-f]{12}\.webp "朝の\\"庭\\""\)\n\n花が咲きました。$/,
  );
  await toLook(page);
  await expect(look(page).locator('figcaption')).toHaveText('朝の"庭"');
  const picture = look(page).locator('figure img');
  await expect(picture).toBeVisible();
  expect(
    await picture.evaluate((img: HTMLImageElement) => img.naturalWidth),
  ).toBe(1280);
  await fits(page);

  // 開き直しても残り、写真の行で押すと、直せる
  await page.reload();
  await toLook(page);
  await expect(picture).toBeVisible();
  await toWrite(page);
  await body(page).press('Control+Home');
  await body(page).press('ArrowDown');
  await body(page).press('ArrowDown');
  await press(page, '写真');
  await expect(dialog(page).getByLabel('添え書き')).toHaveValue('朝の"庭"');
  await dialog(page).getByLabel('添え書き').fill('');
  await dialog(page).getByText('読み上げ用の説明').click();
  await dialog(page).getByLabel('写っているもの').fill('[白]い花');
  await fits(page);
  await press(page, '決める');
  await toLook(page);
  await expect(look(page).getByAltText('[白]い花')).toBeVisible();
  await expect(look(page).locator('figcaption')).toHaveCount(0);

  await press(page, '記事の設定');
  await dialog(page).getByRole('button', { name: '暮らし' }).click();
  await press(page, '閉じる');
  await press(page, '公開する');
  await expect(page.locator('#sent')).toContainText('検査しています');
  expect(server.sent).toHaveLength(1);
  const [{ fields, pictures }] = server.sent;
  expect(pictures).toHaveLength(1);
  // 撮影情報のない、小さくしたものを、本文に書いた名前になる中身で送る
  const bytes = new Uint8Array(pictures[0]);
  expect(checkPicture(bytes)?.extension).toBe('webp');
  expect(fields.body).toContain(`(./${await pictureName(bytes, 'webp')})`);
});

test('やめると入らず、外すと本文から消え、元に戻せる', async ({ page }) => {
  await open(page);
  await press(page, '新しい記事');
  await body(page).fill('雨');
  await choose(page, await small());
  await press(page, 'やめる');
  await expect(body(page)).toHaveValue('雨');
  await choose(page, Buffer.from('ftypheic'), 'IMG_1.HEIC');
  await expect(page.getByRole('alert')).toContainText(
    'IMG_1.HEIC を開けません',
  );

  await add(page, await small());
  await add(page, await small('#c65'));
  await expect(body(page)).toHaveValue(/^雨\n\n!.+\n\n!.+\n\n$/);
  await body(page).press('ArrowUp');
  await body(page).press('ArrowUp');
  await press(page, '写真');
  await press(page, '本文から外す');
  await expect(body(page)).toHaveValue(/^雨\n\n!.+\n\n$/);
  await press(page, '元に戻す');
  await expect(body(page)).toHaveValue(/^雨\n\n!.+\n\n!.+\n\n$/);
  await toLook(page);
  await expect(look(page).locator('img')).toHaveCount(2);
});

test('公開した記事の写真も見え、新しく足した分だけを送る', async ({ page }) => {
  const server = await open(page, '#post-rain');
  await toLook(page);
  await expect(look(page).getByAltText('傘')).toHaveAttribute(
    'src',
    '/old.webp',
  );
  await toWrite(page);
  // カーソルは、終わりの写真の行にある
  const choosing = page.waitForEvent('filechooser');
  await press(page, '写真');
  await expect(dialog(page).getByLabel('添え書き')).toHaveValue('赤い傘');
  await press(page, 'この下に写真を足す');
  const [name, mimeType] = ['2.jpg', 'image/jpeg'];
  await (await choosing).setFiles({ name, mimeType, buffer: await small() });
  await press(page, '本文に入れる');
  await expect(body(page)).toHaveValue(
    /^雨が降りました。\n\n!\[傘\]\(.+ "赤い傘"\)\n\n!\[\]\(.+\)\n\n$/,
  );
  await page.keyboard.type('\n\n![](./photo-111111111111.webp)');
  await toLook(page);
  await expect(look(page).locator('img')).toHaveCount(2);
  await expect(look(page)).toContainText('写真が見つかりません');
  server.refusal = 'no-image';
  await press(page, '変更を公開する');
  await expect(page.getByRole('alert')).toContainText('サイトにもない写真');
  expect(server.sent[0].pictures).toHaveLength(1);
  await fits(page);
});

test('設定や見た目の確認から戻っても、カーソルのあった所に入る', async ({
  page,
}) => {
  await open(page);
  await press(page, '新しい記事');
  await body(page).fill('一\n\n二\n\n三');
  await body(page).press('Control+Home');
  await body(page).press('ArrowDown');
  await body(page).press('ArrowDown');
  await body(page).press('End');
  await toLook(page);
  await press(page, '記事の設定');
  await press(page, '閉じる');
  await toWrite(page);
  await add(page, await small());
  await expect(body(page)).toHaveValue(/^一\n\n二\n\n!.+\n\n\n\n三$/);
});

test('一度に出せる枚数を超えたら、足すときに知らせる', async ({ page }) => {
  await open(page);
  await press(page, '新しい記事');
  for (let i = 0; i < 8; i++) await add(page, await small(`#${i}08040`));
  await press(page, '写真');
  await expect(page.getByRole('alert')).toContainText('8枚まで');
  await expect(dialog(page)).toBeHidden();
});

/** 端末にある写真を、2日前に足したことにする */
const makeOld = (page: Page) =>
  page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve) => {
      const request = indexedDB.open('asasigure', 1);
      request.onsuccess = () => resolve(request.result);
    });
    const store = db
      .transaction('pictures', 'readwrite')
      .objectStore('pictures');
    const all = store.getAll();
    await new Promise((resolve) => (all.onsuccess = resolve));
    for (const picture of all.result) {
      store.put({ ...picture, at: picture.at - 2 * 24 * 60 * 60 * 1000 });
    }
    await new Promise((resolve) => (store.transaction.oncomplete = resolve));
    db.close();
  });

test('写真のページを開いても、記事の写真は消えない', async ({ page }) => {
  await open(page);
  await press(page, '新しい記事');
  await add(page, await small());
  await makeOld(page);
  for (const other of ['photo', 'favorites']) {
    await page.goto(`/write/${other}/`);
    await expect(page.locator('#posts')).toContainText('雨の話');
  }
  await page.goto('/write/blog/');
  await page.locator('#drafts').getByRole('link').click();
  await toLook(page);
  await expect(look(page).locator('img')).toBeVisible();
});

test('端末の空きが足りなければ、足したときに知らせる', async ({ page }) => {
  await open(page);
  await press(page, '新しい記事');
  const session = await page.context().newCDPSession(page);
  await session.send('Storage.overrideQuotaForOrigin', {
    origin: new URL(page.url()).origin,
    quotaSize: 1000,
  });
  await add(page, await phonePhoto());
  await expect(page.getByRole('alert')).toContainText('保存できません');
  await toLook(page);
  await expect(look(page).locator('img')).toBeVisible();
});

test('切り取った写真の行を、開き直したあとに貼っても、写真が出る', async ({
  page,
}) => {
  await open(page);
  await press(page, '新しい記事');
  await add(page, await small());
  await makeOld(page);
  const text = await body(page).inputValue();
  await body(page).fill('あとで貼る');
  await expect(page.getByText('保存しました')).toBeVisible();
  for (let i = 0; i < 2; i++) {
    await page.reload();
    await expect(body(page)).toHaveValue('あとで貼る');
  }
  await body(page).fill(text);
  await toLook(page);
  await expect(look(page).locator('img')).toBeVisible();
  await page.reload();
  await toLook(page);
  await expect(look(page).locator('img')).toBeVisible();
});

test('写真を小さくしている間は、公開できない', async ({ page }) => {
  await page.addInitScript(() => {
    const real = window.createImageBitmap;
    window.createImageBitmap = (async (file: Blob) => {
      await new Promise((resolve) => addEventListener('go', resolve));
      return real(file);
    }) as typeof real;
  });
  await open(page, '#post-rain');
  await body(page).press('Control+Home');
  await choose(page, await small());
  await toLook(page);
  const publish = page.getByRole('button', { name: '変更を公開する' });
  await expect(publish).toBeDisabled();
  await page.evaluate(() => dispatchEvent(new Event('go')));
  await press(page, '本文に入れる');
  await expect(publish).toBeEnabled();
});

test('ほかの下書きが使っている写真を消す前に、確かめる', async ({ page }) => {
  const server = await open(page, '#post-rain');
  const text = await body(page).inputValue();
  await press(page, '戻る');
  await press(page, '新しい記事');
  await page.getByLabel('題名').fill('雨の話の写し');
  await body(page).fill(text);
  await press(page, '戻る');
  await page.locator('#posts').getByRole('link').click();
  await press(page, 'そのほかの操作');
  await press(page, '記事を削除する');
  await press(page, '削除する');
  await expect(dialog(page)).toContainText(
    '下書き「雨の話の写し」も、同じ写真を使っています',
  );
  await fits(page);
  await press(page, 'やめる');
  expect(server.sent).toHaveLength(0);

  // 写真を残す直しなら、聞かない
  await body(page).press('Control+Home');
  await page.keyboard.type('きのう、');
  await toLook(page);
  await press(page, '変更を公開する');
  await expect(page.locator('#sent')).toContainText('検査しています');
  expect(server.sent).toHaveLength(1);
});

test('公開した写真の一覧を読めなくても、写真がないとは言わない', async ({
  page,
}) => {
  // page のほうが、open で決めた返事より先に答える
  await page.route('**/blog/pictures.json', (route) => route.abort());
  await open(page);
  await page.locator('#posts').getByRole('link').click();
  await toLook(page);
  await expect(look(page)).toContainText('赤い傘');
  await expect(look(page)).not.toContainText('写真が見つかりません');
});

test('写真を入れてすぐに書いた文は、写真の下に入る', async ({ page }) => {
  await open(page);
  await press(page, '新しい記事');
  await body(page).fill('前の文。');
  await choose(page, await small());
  await dialog(page).waitFor();
  // ボタンの処理が終わったあと、窓が閉じた知らせ（close）が届く前に書く
  await page.evaluate(async () => {
    document.querySelector<HTMLButtonElement>('#photo-put')!.click();
    for (let i = 0; i < 20; i++) await null;
    document.execCommand('insertText', false, '後の文。');
  });
  await expect(body(page)).toHaveValue(
    /^前の文。\n\n!\[\]\(\.\/photo-[0-9a-f]{12}\.\w+\)\n\n後の文。$/,
  );
});
