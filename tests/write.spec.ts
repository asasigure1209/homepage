import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import {
  emptyFields,
  type Fields,
  type Post,
  type Section,
} from '../src/write/post';
import { giveSession } from './session';
import { expect, hasFavorites, hasPosts, photoCount, test } from './test';

// 書く画面の動き。GitHub の代わりに、決めた返事を返す

type Listed = Post & { section: Section };

const published: Listed = {
  section: 'blog',
  id: 'rain',
  version: 'v1',
  fields: {
    ...emptyFields,
    title: '雨の話',
    body: '雨が降りました。',
    kind: '暮らし',
    date: '2026-12-30',
    slug: 'rain',
  },
};

const favorite: Listed = {
  section: 'favorites',
  // 記事と同じ名前でも、別のもの
  id: 'rain',
  version: 'f1',
  fields: {
    ...emptyFields,
    title: '長ぐつ',
    body: '水たまりに入れます。\nかかとが減りません。',
    kind: '道具',
    art: 'umbrella',
    date: '2026-12-29',
    slug: 'rain',
    best: true,
  },
};

interface Asked {
  method: string;
  body: {
    section: Section;
    fields: Fields;
    base?: { id: string; version: string };
  };
}

/** 書く画面を開く。サーバーに頼んだことは asked に入る */
async function open(
  page: Page,
  path = '/write/blog/',
  posts = [published, favorite],
) {
  const asked: Asked[] = [];
  const server = {
    posts,
    refusal: '',
    progress: 'checking',
    asked,
    /** 終わるまで、公開と削除の返事を待たせる */
    wait: Promise.resolve(),
  };
  await giveSession(page);
  await page.context().route(/\/api\/posts(\?|$)/, async (route) => {
    const method = route.request().method();
    if (method === 'GET') {
      const asks = new URL(route.request().url()).searchParams.get('section');
      const json = server.posts.filter(({ section }) => section === asks);
      return route.fulfill({ json });
    }
    asked.push({ method, body: route.request().postDataJSON() });
    await server.wait;
    if (server.refusal) {
      const status = server.refusal === 'signed-out' ? 401 : 409;
      return route.fulfill({ status, json: { refusal: server.refusal } });
    }
    return route.fulfill({ json: { id: 'rain', commit: 'a'.repeat(40) } });
  });
  await page
    .context()
    .route('**/api/posts/progress?*', (route) =>
      server.progress
        ? route.fulfill({ json: { progress: server.progress } })
        : route.fulfill({ status: 502, body: '' }),
    );
  await page.goto(path);
  return server;
}

const title = (page: Page) => page.getByLabel('題名');
const body = (page: Page) => page.getByLabel('本文');
const look = (page: Page) => page.frameLocator('#preview').locator('article');
const press = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true }).click();
const startNew = (page: Page) => press(page, '新しい記事');
const more = async (page: Page, name: string) => {
  await press(page, 'そのほかの操作');
  await press(page, name);
};
const isWide = (page: Page) => page.viewportSize()!.width >= 900;
/** 狭い画面では、書く所と見た目の確認を切り替える */
const toLook = (page: Page) =>
  isWide(page) ? undefined : press(page, '見た目の確認');
const toWrite = (page: Page) =>
  isWide(page) ? undefined : press(page, '戻る');

const fits = async (page: Page) => {
  const over = await page.evaluate(
    () => document.documentElement.scrollWidth - innerWidth,
  );
  expect(over).toBeLessThanOrEqual(0);
  const axe = new AxeBuilder({ page }).exclude('#preview');
  expect((await axe.analyze()).violations).toEqual([]);
};

test('書いたものは端末に残り、開き直しても続きから書ける', async ({ page }) => {
  await open(page);
  await fits(page);
  await startNew(page);
  await expect(title(page)).toBeFocused();
  await title(page).fill('傘の話');
  await title(page).press('Enter');
  await page.keyboard.type('・ひとつ');
  await page.keyboard.press('Enter');
  await page.keyboard.type('ふたつ');
  await expect(body(page)).toHaveValue('- ひとつ\n- ふたつ');
  await expect(page.getByText('保存しました')).toBeVisible();
  await fits(page);

  await page.reload();
  await expect(body(page)).toHaveValue('- ひとつ\n- ふたつ');
  await press(page, '戻る');
  const draft = page.locator('#drafts').getByRole('link', { name: '傘の話' });
  await draft.click();
  await expect(title(page)).toHaveValue('傘の話');

  await more(page, '下書きを捨てる');
  await press(page, 'やめる');
  await expect(title(page)).toHaveValue('傘の話');
  await more(page, '下書きを捨てる');
  await fits(page);
  await press(page, '捨てる');
  await expect(page.getByRole('button', { name: '新しい記事' })).toBeVisible();
  await expect(draft).toBeHidden();
  await page.reload();
  await expect(draft).toBeHidden();
});

test('入り口から、記事とお気に入りの画面に分かれ、互いに混ざらない', async ({
  page,
}) => {
  await open(page, '/write/');
  const toBlog = page.getByRole('link', { name: '記事' });
  const toFavorites = page.getByRole('link', { name: 'お気に入り' });
  await expect(toFavorites).toContainText('新しく書く、直す');
  await fits(page);

  await toFavorites.click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'お気に入り',
  );
  await expect(page.locator('#posts')).toContainText('長ぐつ');
  await expect(page.locator('#posts').getByRole('link')).toHaveCount(1);
  await page.locator('#posts').getByRole('link').click();
  await page.getByLabel('好きな理由').fill('直しかけです。');
  await press(page, '戻る');
  await fits(page);

  // 記事の画面には、お気に入りの直しかけも、公開したものも出ない。
  // URL の名前が同じ記事は、隠れずに、記事の中身で開く
  await page.getByRole('link', { name: '書く画面の入り口に戻る' }).click();
  await expect(toFavorites).toContainText('下書き 1件');
  await expect(toBlog).toContainText('新しく書く、直す');
  await toBlog.click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('記事');
  await expect(page.locator('#posts').getByRole('link')).toHaveCount(1);
  await expect(page.locator('#drafts')).toBeHidden();
  await page.locator('#posts').getByRole('link', { name: '雨の話' }).click();
  await expect(body(page)).toHaveValue('雨が降りました。');
});

test('別のタブで変えた下書きは、同じ種類の画面にだけ届く', async ({ page }) => {
  await open(page);
  const favorites = await page.context().newPage();
  await favorites.goto('/write/favorites/');
  await expect(favorites.locator('#posts')).toContainText('長ぐつ');
  // 描き直すと、印は消える
  await favorites
    .locator('#posts li')
    .first()
    .evaluate((row) => (row.dataset.mark = 'kept'));

  const other = await page.context().newPage();
  await other.goto('/write/blog/');
  await startNew(other);
  await title(other).fill('傘の話');
  await press(other, '戻る');
  await expect(page.locator('#drafts')).toContainText('傘の話');
  await other.locator('#drafts').getByRole('link').click();
  await more(other, '下書きを捨てる');
  await press(other, '捨てる');
  await expect(page.locator('#drafts')).toBeHidden();
  await expect(favorites.locator('[data-mark="kept"]')).toHaveCount(1);
});

test('端末に保存できないときは、離れる前に確かめる', async ({ page }) => {
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => {
      throw new Error('いっぱい');
    };
  });
  await open(page);
  await startNew(page);
  await title(page).pressSequentially('傘');
  await expect(page.getByRole('alert')).toContainText('保存できません');
  await press(page, '戻る');
  const asked = page.waitForEvent('dialog');
  const leaving = page
    .getByRole('link', { name: '書く画面の入り口に戻る' })
    .click();
  const dialog = await asked;
  expect(dialog.type()).toBe('beforeunload');
  await dialog.dismiss();
  await leaving;
  await expect(page.locator('#drafts')).toContainText('傘');
});

test('お気に入りを、絵を選んで公開できる', async ({ page }) => {
  const server = await open(page, '/write/favorites/');
  await fits(page);
  await press(page, '新しいお気に入り');
  await expect(title(page)).toBeFocused();
  await expect(page.getByRole('toolbar')).toBeHidden();
  await title(page).fill('赤い傘');
  await title(page).press('Enter');
  // 書式のない文なので、記事のようには直さない
  await page.keyboard.type('・軽い');
  await page.keyboard.press('Enter');
  await page.keyboard.type('・丈夫');
  await page.keyboard.press('Control+b');
  const reason = page.getByLabel('好きな理由');
  await expect(reason).toHaveValue('・軽い\n・丈夫');
  await toLook(page);
  const shown = page.frameLocator('#preview').locator('main');
  await expect(shown.getByRole('heading', { level: 1 })).toHaveText('赤い傘');
  await expect(shown).toContainText('・丈夫');
  await fits(page);

  await press(page, '公開する');
  const settings = page.getByRole('dialog', { name: 'お気に入りの設定' });
  await expect(settings.getByLabel('分類', { exact: true })).toBeFocused();
  await expect(settings.getByLabel('日付')).toBeHidden();
  await expect(settings.getByLabel('一覧に出る説明文')).toBeHidden();
  await settings.getByRole('button', { name: '道具' }).click();
  await expect(settings.getByRole('radio')).toHaveCount(10);
  await settings.getByRole('radio', { name: '傘' }).check();
  await settings.getByLabel('とくに好きなもの').check();
  await fits(page);
  await settings.getByRole('button', { name: '閉じる' }).click();
  await expect(shown).toContainText('道具');

  await press(page, '公開する');
  await expect(page.locator('#sent')).toContainText('検査しています');
  expect(server.asked).toEqual([
    {
      method: 'POST',
      body: {
        section: 'favorites',
        fields: {
          ...emptyFields,
          title: '赤い傘',
          body: '・軽い\n・丈夫',
          kind: '道具',
          art: 'umbrella',
          best: true,
        },
      },
    },
  ]);
  server.progress = 'live';
  await page.reload();
  await expect(
    page.getByRole('link', { name: 'お気に入りを見る' }),
  ).toHaveAttribute('href', '/favorites/rain/');
});

test('公開したお気に入りを、直して消せる', async ({ page }) => {
  const server = await open(page, '/write/favorites/');
  const row = page.locator('#posts').getByRole('link', { name: '長ぐつ' });
  await expect(row).toContainText('水たまりに入れます。');
  await expect(row).not.toContainText('かかと');
  await row.click();
  await page.getByLabel('好きな理由').fill('直しました。');
  await toLook(page);
  await press(page, 'お気に入りの設定');
  await expect(page.getByRole('radio', { name: '傘' })).toBeChecked();
  await expect(page.getByLabel('URLの名前')).toBeHidden();
  await press(page, '閉じる');
  await toWrite(page);
  await press(page, '戻る');
  await expect(page.locator('#drafts')).toContainText(
    '公開したお気に入りの直しかけ',
  );
  await page.locator('#drafts').getByRole('link').click();
  await more(page, 'お気に入りを削除する');
  await press(page, '削除する');
  await expect(page.locator('#sent')).toContainText('サイトから消しています');
  expect(server.asked).toEqual([
    {
      method: 'DELETE',
      body: { section: 'favorites', base: { id: 'rain', version: 'f1' } },
    },
  ]);
});

test('好きな理由が長すぎるときは、切らずに知らせる', async ({ page }) => {
  const server = await open(page, '/write/favorites/#post-rain');
  const reason = page.getByLabel('好きな理由');
  await reason.fill('あ'.repeat(1001));
  await toLook(page);
  await press(page, '変更を公開する');
  await expect(page.getByRole('alert')).toContainText(
    '1,000字までです。いまは1,001字',
  );
  await expect(reason).toBeFocused();
  await expect(reason).toHaveValue('あ'.repeat(1001));
  expect(server.asked).toEqual([]);
});

test('お気に入りの原稿は、改行のある、そのままの文でコピーする', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await open(page, '/write/favorites/#post-rain');
  await more(page, '原稿をコピー');
  await expect(page.getByText('原稿をコピーしました')).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    '長ぐつ\n\n水たまりに入れます。\nかかとが減りません。',
  );
});

test('「とくに好きなもの」が4つあると、もう選べない', async ({ page }) => {
  const plain = (id: string, best: boolean): Listed => ({
    ...favorite,
    id,
    fields: { ...favorite.fields, title: id, best },
  });
  const posts = ['a', 'b', 'c', 'd'].map((id) => plain(id, true));
  await open(page, '/write/favorites/', [...posts, plain('e', false)]);
  const best = page.getByLabel('とくに好きなもの');
  for (const [name, usable] of [
    ['e', false],
    ['a', true],
  ] as const) {
    await page.locator('#posts').getByRole('link', { name }).click();
    await toLook(page);
    await press(page, 'お気に入りの設定');
    await expect(best).toBeEnabled({ enabled: usable });
    await fits(page);
    await press(page, '閉じる');
    await toWrite(page);
    await press(page, '戻る');
  }
});

test('種類がなかったころの下書きは、記事として開ける', async ({ page }) => {
  await open(page);
  await page.evaluate(() => {
    const key = 'old';
    const fields = { title: '前の下書き', body: '本文', art: 'puddle' };
    localStorage.setItem(
      `asasigure:draft:${key}`,
      JSON.stringify({ key, fields, updatedAt: Date.now() }),
    );
  });
  await page.reload();
  await page.locator('#drafts').getByRole('link').click();
  await expect(body(page)).toHaveValue('本文');
});

test('何も書かずに戻ると、下書きは増えない', async ({ page }) => {
  await open(page);
  await startNew(page);
  await press(page, '戻る');
  await startNew(page);
  await title(page).fill('a');
  await title(page).fill('');
  await press(page, '戻る');
  await expect(page.locator('#posts')).toContainText('雨の話');
  await expect(page.locator('#drafts')).toBeHidden();
});

test('書式のボタンを押しても本文にとどまり、元に戻せる', async ({ page }) => {
  await open(page);
  await startNew(page);
  await body(page).fill('雨');
  await body(page).selectText();
  await press(page, '太字');
  await expect(body(page)).toHaveValue('**雨**');
  await expect(body(page)).toBeFocused();
  await press(page, '見出し');
  await expect(body(page)).toHaveValue('## **雨**');
  await press(page, '元に戻す');
  await press(page, '元に戻す');
  await expect(body(page)).toHaveValue('雨');
  await press(page, 'やり直す');
  await expect(body(page)).not.toHaveValue('雨');
});

test('見た目を確かめ、設定を決めて公開すると、サイトに出るまで見届ける', async ({
  page,
}) => {
  const server = await open(page);
  await startNew(page);
  await title(page).fill('傘の話');
  await body(page).fill('一行目。\n二行目。');
  await toLook(page);
  await expect(look(page).getByRole('heading', { level: 1 })).toHaveText(
    '傘の話',
  );
  await expect(look(page).locator('p br')).toHaveCount(1);
  await fits(page);

  // 分類がないと、設定が開く
  await press(page, '公開する');
  const settings = page.getByRole('dialog', { name: '記事の設定' });
  await expect(settings.getByLabel('分類', { exact: true })).toBeFocused();
  expect(server.asked).toEqual([]);
  await fits(page);
  await settings.getByRole('button', { name: '散歩' }).click();
  await expect(settings.getByLabel('一覧に出る説明文')).toHaveAttribute(
    'placeholder',
    '一行目。二行目。',
  );
  await settings.getByRole('radio', { name: '水たまり' }).check();
  await settings.getByLabel('日付').fill('2026-12-01');
  await settings.getByLabel('URLの名前').fill('Umbrella Story!');
  await settings.getByRole('button', { name: '閉じる' }).click();
  await expect(look(page)).toContainText('2026年12月1日');

  await press(page, '公開する');
  await expect(page.locator('#sent')).toContainText('検査しています');
  await expect(page.locator('#drafts')).toBeHidden();
  const entrance = await page.context().newPage();
  await entrance.goto('/write/');
  await expect(entrance.getByRole('link', { name: '記事' })).toContainText(
    '確認中 1件',
  );
  await entrance.close();
  expect(server.asked).toEqual([
    {
      method: 'POST',
      body: {
        section: 'blog',
        fields: {
          title: '傘の話',
          body: '一行目。\n二行目。',
          kind: '散歩',
          description: '',
          art: 'puddle',
          date: '2026-12-01',
          slug: 'umbrella-story',
          best: false,
          alt: '',
        },
      },
    },
  ]);

  server.progress = 'live';
  await page.reload();
  await expect(page.locator('#news')).toContainText('「傘の話」を公開しました');
  await expect(page.getByRole('link', { name: '記事を見る' })).toHaveAttribute(
    'href',
    '/blog/rain/',
  );
  await expect(page.locator('#sent')).toBeHidden();
  await fits(page);
});

test('題名や本文がないと、公開しない', async ({ page }) => {
  const server = await open(page);
  await startNew(page);
  await body(page).fill('本文');
  await toLook(page);
  await press(page, '公開する');
  await expect(page.getByRole('alert')).toContainText('題名がまだありません');
  await expect(title(page)).toBeFocused();
  expect(server.asked).toEqual([]);
});

test('公開できなかったら下書きに戻り、書いたものは消えない', async ({
  page,
}) => {
  const server = await open(page, '/write/blog/#post-rain');
  await body(page).fill('書き直しました。');
  await toLook(page);

  server.refusal = 'changed';
  await press(page, '変更を公開する');
  await expect(page.getByRole('alert')).toContainText('別の所で変わっています');
  await fits(page);

  server.refusal = '';
  await press(page, '変更を公開する');
  await expect(page.locator('#sent')).toContainText('雨の話');
  server.progress = 'failed';
  await page.reload();
  await expect(page.locator('#news')).toContainText('公開できませんでした');
  await page.locator('#drafts').getByRole('link').click();
  await expect(body(page)).toHaveValue('書き直しました。');
});

/** 返事を止めておき、呼ぶと進める */
function hold(server: { wait: Promise<void> }) {
  let release = () => {};
  server.wait = new Promise((resolve) => (release = resolve));
  return release;
}

test('送っている間は書き足せず、返事の前に閉じても、勝手に送り直さない', async ({
  page,
}) => {
  const server = await open(page, '/write/blog/#post-rain');
  await body(page).fill('書き直しました。');
  await toLook(page);
  hold(server);
  await press(page, '変更を公開する');
  await expect.poll(() => server.asked.length).toBe(1);
  await expect(page.locator('#desk')).toHaveAttribute('inert');

  await page.reload();
  await expect(page.locator('#sent')).toContainText('送っています');
  await page.clock.setSystemTime(Date.now() + 4 * 60 * 1000);
  await page.reload();
  await expect(page.locator('#sent')).toContainText('確かめられません');
  await fits(page);
  expect(server.asked).toHaveLength(1);

  await press(page, '下書きに戻す');
  await page.locator('#drafts').getByRole('link').click();
  await expect(body(page)).toHaveValue('書き直しました。');
});

test('返事の途中で切れたら、書いたものを残して知らせる', async ({ page }) => {
  await open(page, '/write/blog/#post-rain');
  await body(page).fill('書き直しました。');
  await toLook(page);
  await page.route(/\/api\/posts(\?|$)/, (route) =>
    route.fulfill({ body: '{"id":"ra', contentType: 'application/json' }),
  );
  await press(page, '変更を公開する');
  await expect(page.getByRole('alert')).toContainText('返事が届きませんでした');
  await toWrite(page);
  await body(page).fill('出すつもりのない文。');
  await press(page, '戻る');
  await page.reload();
  await expect(page.locator('#sent')).toBeHidden();
  await expect(page.locator('#drafts')).toContainText('出すつもりのない文');
});

test('送っている間に一覧に戻っても、公開できなかったことを知らせる', async ({
  page,
}) => {
  const server = await open(page);
  await page.getByRole('link', { name: '雨の話' }).click();
  await body(page).fill('書き直しました。');
  await toLook(page);
  const release = hold(server);
  server.refusal = 'busy';
  await press(page, '変更を公開する');
  await page.goBack();
  await expect(page.locator('#sent')).toContainText('送っています');
  // 待っている間も、ほかの記事を書ける
  await startNew(page);
  await title(page).pressSequentially('次');
  await expect(title(page)).toHaveValue('次');
  await press(page, '戻る');
  release();
  await expect(page.locator('#news')).toContainText('ひとつ前の公開');
  await expect(page.locator('#drafts')).toContainText('書き直しました');
});

test('別の所で変わっていたら、取り消して開くと新しいほうが出る', async ({
  page,
}) => {
  const server = await open(page, '/write/blog/#post-rain');
  await body(page).fill('古い画面で直した。');
  await toLook(page);
  const { fields } = published;
  server.posts = [
    {
      ...published,
      version: 'v2',
      fields: { ...fields, body: '新しい本文。' },
    },
  ];
  server.refusal = 'changed';
  await press(page, '変更を公開する');
  await expect(page.getByRole('alert')).toContainText('別の所で変わっています');
  await toWrite(page);
  await more(page, '変更を取り消す');
  await press(page, '取り消す');
  await page.locator('#posts').getByRole('link', { name: '雨の話' }).click();
  await expect(body(page)).toHaveValue('新しい本文。');
});

test('公開の進みを聞けないだけなら、下書きに戻さない', async ({ page }) => {
  const server = await open(page, '/write/blog/#post-rain');
  await body(page).fill('書き直しました。');
  await toLook(page);
  await press(page, '変更を公開する');
  await expect(page.locator('#sent')).toContainText('検査しています');

  // 1時間後に開いたら、つながらない
  server.progress = '';
  await page.clock.setSystemTime(Date.now() + 60 * 60 * 1000);
  const asked = page.waitForResponse('**/api/posts/progress?*');
  await page.reload();
  await asked;
  await expect(
    page.getByRole('button', { name: '下書きに戻す' }),
  ).toBeVisible();
  await expect(page.locator('#drafts')).toBeHidden();
  server.progress = 'live';
  await page.reload();
  await expect(page.locator('#news')).toContainText('公開しました');
});

test('ほかのタブで書き直し始めた下書きを、前の中身に戻さない', async ({
  page,
}) => {
  const server = await open(page, '/write/blog/#post-rain');
  await body(page).fill('書き直しました。');
  await toLook(page);
  await press(page, '変更を公開する');
  await expect(page.locator('#sent')).toContainText('検査しています');

  // こちらのタブは、失敗の返事を受け取る直前で止まっている
  let release = () => {};
  const stop = new Promise<void>((resolve) => (release = resolve));
  await page.route('**/api/posts/progress?*', async (route) => {
    await stop;
    await route.fulfill({ json: { progress: 'failed' } });
  });
  const waiting = page.waitForRequest('**/api/posts/progress?*');
  await page.reload();
  await waiting;

  server.progress = 'failed';
  const other = await page.context().newPage();
  await other.goto('/write/blog/');
  await other.locator('#drafts').getByRole('link').click();
  await body(other).fill('さらに書き足しました。');
  const answered = page.waitForResponse('**/api/posts/progress?*');
  release();
  await answered;
  await expect(page.locator('#drafts')).toContainText('さらに書き足しました');
  await other.reload();
  await expect(body(other)).toHaveValue('さらに書き足しました。');
});

test('公開した記事を直しかけても、取り消せば元のまま', async ({ page }) => {
  await open(page, '/write/blog/#post-rain');
  await expect(title(page)).toHaveValue('雨の話');
  await press(page, 'そのほかの操作');
  await expect(
    page.getByRole('button', { name: '変更を取り消す' }),
  ).toBeHidden();
  await page.keyboard.press('Escape');

  await title(page).fill('雪の話');
  await toLook(page);
  await press(page, '記事の設定');
  await expect(page.getByLabel('日付')).toBeHidden();
  await expect(page.getByLabel('URLの名前')).toBeHidden();
  await press(page, '閉じる');
  await toWrite(page);
  await press(page, '戻る');
  await expect(page.locator('#drafts')).toContainText('公開した記事の直しかけ');
  await expect(page.locator('#posts').getByRole('link')).toHaveCount(0);

  await page.locator('#drafts').getByRole('link').click();
  await more(page, '変更を取り消す');
  await press(page, '取り消す');
  await page.locator('#posts').getByRole('link', { name: '雨の話' }).click();
  await expect(title(page)).toHaveValue('雨の話');
});

test('公開した記事は、1回確かめてから削除する', async ({ page }) => {
  const server = await open(page, '/write/blog/#post-rain');
  await more(page, '記事を削除する');
  await press(page, 'やめる');
  expect(server.asked).toEqual([]);
  await more(page, '記事を削除する');
  await press(page, '削除する');
  await expect(page.locator('#sent')).toContainText('サイトから消しています');
  expect(server.asked).toEqual([
    {
      method: 'DELETE',
      body: { section: 'blog', base: { id: 'rain', version: 'v1' } },
    },
  ]);
  server.progress = 'live';
  server.posts = [];
  await page.reload();
  await expect(page.locator('#news')).toContainText('「雨の話」を削除しました');
  await expect(page.locator('#posts-state')).toHaveText('まだありません');
});

test('書いている間にログインが切れても、書いたものは残る', async ({ page }) => {
  const server = await open(page);
  await startNew(page);
  await title(page).fill('傘の話');
  await body(page).fill('本文');
  await toLook(page);
  await press(page, '記事の設定');
  await press(page, '散歩');
  await press(page, '閉じる');
  server.refusal = 'signed-out';
  await press(page, '公開する');
  await expect(page.getByRole('alert')).toContainText('ログインが切れました');
  await expect(
    page.getByRole('button', { name: 'GitHubでログイン' }),
  ).toBeVisible();

  // ログインしていなければ、入り口に戻る
  await page.context().clearCookies();
  await page.goto('/write/blog/');
  await expect(page).toHaveURL(/\/write\/(#.*)?$/);
  await expect(page.getByText('傘の話')).toBeHidden();
  await giveSession(page);
  await page.goto('/write/blog/');
  await expect(page.locator('#drafts')).toContainText('傘の話');
});

for (const [section, list, exists] of [
  ['blog', '#posts', hasPosts],
  ['favorites', '#favorites', hasFavorites],
  ['photo', 'main', photoCount > 0],
] as const)
  test(`/${section}/ の「編集する」は、ログインした端末にだけ出る`, async ({
    page,
  }) => {
    test.skip(!exists, '1つもない');
    const edit = page.getByRole('link', { name: '編集する' });
    await page.goto(`/${section}/`);
    await page.locator(list).getByRole('link').first().click();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    const address = page.url();
    await expect(edit).toHaveCount(0);

    await open(page);
    await page.goto(address);
    const id = new URL(address).pathname.split('/')[2];
    await expect(edit).toHaveAttribute('href', `/write/${section}/#post-${id}`);

    await page.goto('/write/');
    await press(page, 'ログアウト');
    await expect(
      page.getByRole('button', { name: 'GitHubでログイン' }),
    ).toBeVisible();
    await page.waitForLoadState('load');
    await page.goto(address);
    await expect(edit).toHaveCount(0);
  });

test('見た目の確認は、記事にあるスクリプトを動かさず、どんな書き方でも崩れない', async ({
  page,
}) => {
  await open(page);
  await startNew(page);
  await title(page).fill('いろいろ');
  await body(page).fill(
    [
      '# 大見出し',
      '#### 小見出し',
      '> 引用\n> 二行目',
      '1. 番号\n   - 中\n\n2. 次',
      `| 表 | ${'長い見出し'.repeat(8)} | 列 | 列 | 列 | 列 |\n|---|---|---|---|---|---|\n| 1 | 2 | 3 | 4 | 5 | 6 |`,
      `\`\`\`js\nconst long = '${'x'.repeat(200)}';\n\`\`\``,
      'https://example.com/'.padEnd(200, 'a'),
      '---',
      '<img src="x" onerror="top.hacked = 1" alt=""><script>top.hacked = 1</script>',
    ].join('\n\n'),
  );
  await toLook(page);
  await expect(look(page).locator('table')).toBeVisible();
  expect(await page.evaluate(() => 'hacked' in window)).toBe(false);

  // 同じ見た目を、ふつうのページとして調べる
  const html = await page.locator('#preview').getAttribute('srcdoc');
  await page.route('**/looks', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: html!.replace(/<img src="x"[^]*?<\/script>/, ''),
    }),
  );
  await page.goto('/looks');
  const over = await page.evaluate(
    () => document.documentElement.scrollWidth - innerWidth,
  );
  expect(over).toBeLessThanOrEqual(0);
  const { violations } = await new AxeBuilder({ page })
    .disableRules(['heading-order'])
    .analyze();
  expect(violations).toEqual([]);
});

test('広い画面では、幅いっぱいに使い、どのボタンも見切れない', async ({
  page,
}) => {
  test.skip(!isWide(page));
  await open(page, '/write/blog/#post-rain');
  for (const width of [900, 1280, 1920]) {
    await page.setViewportSize({ width, height: 800 });
    expect(await page.locator('#desk').boundingBox()).toMatchObject({
      x: 0,
      width,
    });
    for (const button of await page.locator('#desk button:visible').all()) {
      await expect(button).toBeInViewport({ ratio: 1 });
    }
    await fits(page);
  }
});
