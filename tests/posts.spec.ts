import type { APIRequestContext } from '@playwright/test';
import { emptyFields, type Fields } from '../src/write/post';
import { expect, test } from './test';
import { giveSession, OWNER } from './session';

// 記事を GitHub に出し入れする所。相手は fake-repository.mjs で、中身を最後まで持ち続ける。
// ひとつずつ順に行う（playwright.config.ts の server）
test.describe.configure({ mode: 'serial' });

const origin = 'http://localhost:4321';
const post = (fields: Partial<Fields> = {}): Fields => ({
  ...emptyFields,
  title: '題名',
  body: '最初の段落。\n\nつづき。',
  kind: '散歩',
  ...fields,
});

const send = async (
  request: APIRequestContext,
  method: 'POST' | 'DELETE',
  data: unknown,
) => {
  const response = await request.fetch('/api/posts', {
    method,
    data: data as object,
    headers: { origin },
  });
  return { status: response.status(), ...(await response.json()) };
};
const list = async (request: APIRequestContext) =>
  (await request.get('/api/posts')).json();
const find = async (request: APIRequestContext, id: string) =>
  (await list(request)).find((post: { id: string }) => post.id === id);
const progress = async (request: APIRequestContext, commit: string) =>
  (await (await request.get(`/api/posts/progress?commit=${commit}`)).json())
    .progress;
/** 終わるまで聞き、途中の様子も返す */
const finish = async (request: APIRequestContext, commit: string) => {
  const seen: string[] = [];
  await expect
    .poll(async () => {
      seen.push(await progress(request, commit));
      return ['live', 'failed'].includes(seen.at(-1)!);
    })
    .toBe(true);
  return [...new Set(seen)];
};

test('ログインしていない人と、別の人は、読むことも書くこともできない', async ({
  page,
}) => {
  const base = { id: 'drawing', version: 'x' };
  for (const id of [undefined, OWNER + 1]) {
    if (id) await giveSession(page, id);
    const { request } = page;
    const answers = [
      await request.get('/api/posts'),
      await request.get(`/api/posts/progress?commit=${'0'.repeat(40)}`),
      await request.post('/api/posts', {
        data: { fields: post() },
        headers: { origin },
      }),
      await request.delete('/api/posts', {
        data: { base },
        headers: { origin },
      }),
      await request.post('/write/preview', {
        data: post(),
        headers: { origin },
      }),
    ];
    for (const answer of answers) {
      expect(answer.status(), answer.url()).toBe(401);
      expect(await answer.text()).not.toContain('絵を描きました');
    }
  }
});

test.describe('ログインした本人', () => {
  test.beforeEach(({ page }) => giveSession(page));

  test('ほかのサイトからの頼みと、形の違う頼みは断る', async ({ page }) => {
    const { request } = page;
    for (const from of ['https://example.com', undefined]) {
      for (const [path, method, status] of [
        ['/api/posts', 'POST', 400],
        ['/api/posts', 'DELETE', 400],
        ['/write/preview', 'POST', 404],
      ] as const) {
        const answer = await request.fetch(path, {
          method,
          data: { fields: post() },
          headers: from ? { origin: from } : {},
        });
        expect(answer.status(), `${method} ${path}`).toBe(status);
      }
    }

    const broken: unknown[] = [
      null,
      {},
      { fields: post({ title: ' ' }) },
      { fields: post({ body: '' }) },
      { fields: post({ kind: '' }) },
      { fields: post({ slug: '../../../x' }) },
      { fields: post({ slug: 'A' }) },
      { fields: post({ date: '2027-13-01' }) },
      { fields: post({ date: '2027-01-01\nart: book' }) },
      { fields: { ...post(), art: 'nai' } },
      { fields: post(), base: { id: '../config', version: 'x' } },
      { fields: post(), base: null },
    ];
    for (const data of broken) {
      expect(await send(request, 'POST', data), JSON.stringify(data)).toEqual({
        status: 400,
        refusal: 'invalid',
      });
    }
    // 画像のファイルはまだ送れないので、出すとサイトを作れなくなる
    expect(
      await send(request, 'POST', { fields: post({ body: '![傘](./a.jpg)' }) }),
    ).toEqual({ status: 400, refusal: 'no-image' });
    expect(await send(request, 'DELETE', { base: { id: '..' } })).toEqual({
      status: 400,
      refusal: 'invalid',
    });
    expect(await list(request)).toHaveLength(1);
  });

  test('記事を出し、直し、消せる', async ({ page }) => {
    const { request } = page;
    const written = post({
      title: '[skip ci] 引用符" と 改行 \\n: #',
      body: '＃ 見出し\n\n最初の段落。\n---\n・ひとつ',
      date: '2027-01-02',
      art: 'puddle',
    });
    const sent = await send(request, 'POST', { fields: written });
    expect(sent).toMatchObject({ status: 200, id: '2027-01-02' });

    // 終わる前は、次を受け付けない
    expect(
      await send(request, 'POST', { fields: post({ title: '次' }) }),
    ).toEqual({ status: 409, refusal: 'busy' });
    expect(await finish(request, sent.commit)).toEqual([
      'checking',
      'deploying',
      'live',
    ]);

    const made = await find(request, '2027-01-02');
    expect(made.fields).toEqual({
      ...written,
      body: '## 見出し\n\n最初の段落。\n---\n- ひとつ',
      slug: '2027-01-02',
    });
    // 返事が届かずに、もう一度押したとき。2つにはならない
    expect(await send(request, 'POST', { fields: written })).toMatchObject({
      id: '2027-01-02',
      commit: sent.commit,
    });

    // 日付と URL は、送っても変わらない
    const base = { id: made.id, version: made.version };
    const changed = post({ title: '直した', date: '2020-01-01', slug: 'b' });
    const edit = await send(request, 'POST', { fields: changed, base });
    expect(edit).toMatchObject({ status: 200, id: '2027-01-02' });
    await finish(request, edit.commit);
    const edited = await find(request, '2027-01-02');
    expect(edited.fields).toMatchObject({
      title: '直した',
      date: '2027-01-02',
      slug: '2027-01-02',
      description: '',
    });

    // 前に開いたままの画面からは、上書きも削除もできない
    for (const [method, fields] of [
      ['POST', post({ title: '古い画面' })],
      ['DELETE', undefined],
    ] as const) {
      expect(await send(request, method, { fields, base })).toEqual({
        status: 409,
        refusal: 'changed',
      });
    }

    const { id, version } = edited;
    const gone = await send(request, 'DELETE', { base: { id, version } });
    expect((await finish(request, gone.commit)).at(-1)).toBe('live');
    expect(await find(request, id)).toBeUndefined();
    expect(await send(request, 'DELETE', { base: { id, version } })).toEqual({
      status: 200,
      id,
      commit: gone.commit,
    });
  });

  test('URL の名前は、決めたとおりか、空いているものになる', async ({
    page,
  }) => {
    const { request } = page;
    const date = '2027-01-03';
    const ids = [];
    for (const title of ['1つめ', '2つめ']) {
      const sent = await send(request, 'POST', {
        fields: post({ title, date }),
      });
      await finish(request, sent.commit);
      ids.push(sent.id);
    }
    expect(ids).toEqual([date, `${date}-2`]);
    expect(
      await send(request, 'POST', { fields: post({ slug: 'drawing' }) }),
    ).toEqual({ status: 409, refusal: 'taken' });
  });

  test('いまある記事は、開いて出し直しても中身が変わらない', async ({
    page,
  }) => {
    const { request } = page;
    const { id, version, fields } = await find(request, 'drawing');
    expect(fields).toMatchObject({ art: 'sigureni', description: '' });
    expect(fields.body).toMatch(/^<svg [\s\S]+<\/svg>\n\n絵を描きました。/);
    const base = { id, version };
    const sent = await send(request, 'POST', { fields, base });
    await finish(request, sent.commit);
    expect((await find(request, id)).fields).toEqual(fields);
  });

  test('検査に落ちたら、サイトは変わらず、続けて出し直せる', async ({
    page,
  }) => {
    const { request } = page;
    const slug = 'retry';
    const bad = await send(request, 'POST', {
      fields: post({ title: '検査に落ちる', slug }),
    });
    expect(await finish(request, bad.commit)).toEqual(['checking', 'failed']);
    expect(await find(request, slug)).toBeUndefined();
    const good = await send(request, 'POST', { fields: post({ slug }) });
    expect((await finish(request, good.commit)).at(-1)).toBe('live');
  });

  test('画面から書いて公開すると、サイトに出たことが分かる', async ({
    page,
  }) => {
    await page.goto('/write/');
    await page.getByRole('button', { name: '新しく書く' }).click();
    await page.getByLabel('題名').fill('画面から');
    await page.getByLabel('本文').fill('本文です。');
    await page.getByRole('button', { name: '公開する' }).click();
    await page.getByRole('button', { name: '散歩' }).click();
    await page.getByRole('button', { name: '閉じる' }).click();
    await page.getByRole('button', { name: '公開する' }).click();
    await expect(page.getByText('検査しています')).toBeVisible();
    await expect(async () => {
      await page.reload();
      await expect(page.getByText('「画面から」を公開しました。')).toBeVisible({
        timeout: 500,
      });
    }).toPass();
    await expect(page.locator('#posts')).toContainText('画面から');
    await expect(page.locator('#drafts')).toBeHidden();
  });
});
