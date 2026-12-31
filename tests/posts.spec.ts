import type { APIRequestContext } from '@playwright/test';
import { emptyFields, pictureName, type Fields } from '../src/write/post';
import { cleanPhoto, phonePhoto } from './pictures';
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

/** data に section がなければ、記事として送る */
const send = async (
  request: APIRequestContext,
  method: 'POST' | 'DELETE',
  data: unknown,
) => {
  const response = await request.fetch('/api/posts', {
    method,
    data: data && { section: 'blog', ...data },
    headers: { origin },
  });
  return { status: response.status(), ...(await response.json()) };
};
const list = async (request: APIRequestContext, section = 'blog') =>
  (await request.get(`/api/posts?section=${section}`)).json();
const find = async (request: APIRequestContext, id: string, section?: string) =>
  (await list(request, section)).find((post: { id: string }) => post.id === id);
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

const photo = (fields: Partial<Fields> = {}): Fields => ({
  ...emptyFields,
  title: '写真',
  ...fields,
});
const toForm = async (photos: Partial<Fields>[], picture?: Buffer) => {
  const form = new FormData();
  for (const fields of photos) {
    form.append('fields', JSON.stringify(photo(fields)));
    const bytes = picture ?? (await cleanPhoto());
    form.append('picture', new Blob([new Uint8Array(bytes)]));
  }
  return form;
};
const sendPhotos = async (request: APIRequestContext, multipart: FormData) => {
  const response = await request.post('/api/photos', {
    multipart,
    headers: { origin },
  });
  return { status: response.status(), body: await response.json() };
};

test('ログインしていない人と、別の人は、読むことも書くこともできない', async ({
  page,
}) => {
  const base = { id: 'drawing', version: 'x' };
  for (const id of [undefined, OWNER + 1]) {
    if (id) await giveSession(page, id);
    const { request } = page;
    const answers = [
      await request.get('/api/posts?section=blog'),
      await request.get(`/api/posts/progress?commit=${'0'.repeat(40)}`),
      await request.post('/api/posts', {
        data: { section: 'blog', fields: post() },
        headers: { origin },
      }),
      await request.delete('/api/posts', {
        data: { section: 'blog', base },
        headers: { origin },
      }),
      await request.post('/api/photos', {
        multipart: await toForm([{ title: '写真' }]),
        headers: { origin },
      }),
      await request.post('/write/preview', {
        data: { section: 'blog', fields: post() },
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
          data: { section: 'blog', fields: post() },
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
      { fields: post({ best: 'yes' as never }) },
      { section: '../config', fields: post() },
      { section: 'photo', fields: post() },
      { section: undefined, fields: post() },
      { section: 'favorites', fields: post({ body: 'あ'.repeat(1001) }) },
    ];
    for (const data of broken) {
      expect(await send(request, 'POST', data), JSON.stringify(data)).toEqual({
        status: 400,
        refusal: 'invalid',
      });
    }
    for (const query of ['', '?section=sigureni', '?section=../config']) {
      expect((await request.get(`/api/posts${query}`)).status()).toBe(400);
    }
    // 写真がないまま出すと、サイトを作れなくなる
    expect(
      await send(request, 'POST', { fields: post({ body: '![傘](./a.jpg)' }) }),
    ).toEqual({ status: 400, refusal: 'no-image' });
    expect(await send(request, 'DELETE', { base: { id: '..' } })).toEqual({
      status: 400,
      refusal: 'invalid',
    });
    expect(await list(request)).toHaveLength(1);
    expect(await list(request, 'favorites')).toHaveLength(1);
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

  test('写真の入った記事を出し、使わなくなった写真を消せる', async ({
    page,
  }) => {
    const { request } = page;
    const colors = ['#123456', '#654321'];
    const photos = await Promise.all(colors.map(cleanPhoto));
    const [one, two] = await Promise.all(
      photos.map((bytes) => pictureName(new Uint8Array(bytes), 'webp')),
    );
    const write = (names: string[], slug: string) =>
      post({
        title: slug,
        slug,
        body: names.map((name) => `![](./${name})`).join('\n\n'),
      });
    const sendForm = async (data: unknown, pictures: Buffer[]) => {
      const multipart = new FormData();
      multipart.append('post', JSON.stringify(data));
      for (const bytes of pictures) {
        multipart.append('picture', new Blob([new Uint8Array(bytes)]));
      }
      const headers = { origin };
      const answer = await request.post('/api/posts', { multipart, headers });
      return { status: answer.status(), ...(await answer.json()) };
    };
    const section = 'blog';
    const fields = write([one, two], 'photos');

    // 足りない写真、撮影情報のある写真、多すぎる写真は断る
    const refused = (refusal: string) => ({ status: 400, refusal });
    const [first] = photos;
    expect(await sendForm({ section, fields }, [first])).toEqual(
      refused('no-image'),
    );
    expect(
      await sendForm({ section, fields }, [
        await phonePhoto({ width: 90, height: 60 }),
      ]),
    ).toEqual(refused('bad-picture'));
    expect(await sendForm({ section, fields }, Array(9).fill(first))).toEqual(
      refused('invalid'),
    );

    const sent = await sendForm({ section, fields }, photos);
    expect(sent).toMatchObject({ status: 200, id: 'photos' });
    expect((await finish(request, sent.commit)).at(-1)).toBe('live');
    expect(await sendForm({ section, fields }, photos)).toEqual(sent);

    // もうある写真は、送らなくてもよい
    const other = await send(request, 'POST', {
      fields: write([one], 'other'),
    });
    expect(other.status).toBe(200);
    await finish(request, other.commit);

    // 手で置いた画像は、使わなくなっても消えない
    for (const slug of ['hand', 'hand-again']) {
      const sent = await send(request, 'POST', {
        fields: write(['rain.webp'], slug),
      });
      expect(sent.status).toBe(200);
      await finish(request, sent.commit);
      const { version } = await find(request, slug);
      const gone = await send(request, 'DELETE', {
        base: { id: slug, version },
      });
      await finish(request, gone.commit);
    }

    // two は、どの記事からも消えたので、ファイルも消える。one は other が使っている
    const { version } = await find(request, 'photos');
    const edit = await send(request, 'POST', {
      fields: { ...fields, body: '写真を外した' },
      base: { id: 'photos', version },
    });
    expect(edit.status).toBe(200);
    await finish(request, edit.commit);
    const isKept = async (name: string) =>
      (await send(request, 'POST', { fields: write([name], 'probe') }))
        .refusal !== 'no-image';
    expect(await isKept(two)).toBe(false);
    const still = await send(request, 'POST', {
      fields: write([one], 'third'),
    });
    expect(still.status).toBe(200);
    await finish(request, still.commit);
    for (const id of ['third', 'other']) {
      const { version } = await find(request, id);
      const gone = await send(request, 'DELETE', { base: { id, version } });
      await finish(request, gone.commit);
    }
    expect(await isKept(one)).toBe(false);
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

  test('お気に入りを出し、直し、消せる', async ({ page }) => {
    const { request } = page;
    const section = 'favorites';
    const written = post({
      title: '"引用符" と: #',
      // 好きな理由は、書式のない文。記事のようには直さない
      body: '＃ 1行目\n\n・ひとつ\n---\nbest: true\n![傘](./a.jpg)',
      kind: '道具',
      date: '2027-01-02',
      art: 'umbrella',
    });
    const sent = await send(request, 'POST', { section, fields: written });
    expect(sent).toMatchObject({ status: 200, id: '2027-01-02' });
    expect((await finish(request, sent.commit)).at(-1)).toBe('live');
    const made = await find(request, sent.id, section);
    expect(made.fields).toEqual({ ...written, slug: sent.id });
    // 記事の一覧には出ない
    expect(await find(request, sent.id)).toBeUndefined();
    expect(
      await send(request, 'POST', { section, fields: written }),
    ).toMatchObject({ id: sent.id, commit: sent.commit });

    const { id, version } = made;
    // 同じ名前でも、記事のほうにはない
    expect(await send(request, 'DELETE', { base: { id, version } })).toEqual({
      status: 200,
      id,
      commit: sent.commit,
    });
    const fields = { ...made.fields, body: '直した', best: true };
    const base = { id, version };
    const edit = await send(request, 'POST', { section, fields, base });
    await finish(request, edit.commit);
    const edited = await find(request, id, section);
    expect(edited.fields).toEqual(fields);

    const gone = await send(request, 'DELETE', {
      section,
      base: { id, version: edited.version },
    });
    expect((await finish(request, gone.commit)).at(-1)).toBe('live');
    expect(await find(request, id, section)).toBeUndefined();
  });

  test('いまあるお気に入りは、開いて出し直しても中身が変わらない', async ({
    page,
  }) => {
    const { request } = page;
    const section = 'favorites';
    const { id, version, fields } = await find(request, 'umbrella', section);
    expect(fields).toMatchObject({
      body: 'たたむと、ぬれた面が内側になります。\n電車でも、となりの人をぬらしません。',
      description: '',
      art: 'umbrella',
      best: true,
    });
    const base = { id, version };
    const sent = await send(request, 'POST', { section, fields, base });
    await finish(request, sent.commit);
    expect((await find(request, id, section)).fields).toEqual(fields);
  });

  test('「とくに好きなもの」は、4つまでしか選べない', async ({ page }) => {
    const { request } = page;
    const section = 'favorites';
    const favorite = (slug: string, best = true) => ({
      section,
      fields: post({ title: slug, slug, best }),
    });
    // はじめから1つある
    for (const slug of ['second', 'third', 'fourth']) {
      const sent = await send(request, 'POST', favorite(slug));
      expect(sent.status).toBe(200);
      await finish(request, sent.commit);
    }
    const refused = { status: 409, refusal: 'too-many' };
    expect(await send(request, 'POST', favorite('fifth'))).toEqual(refused);

    const plain = await send(request, 'POST', favorite('fifth', false));
    await finish(request, plain.commit);
    const { id, version, fields } = await find(request, 'fifth', section);
    const base = { id, version };
    expect(
      await send(request, 'POST', {
        section,
        base,
        fields: { ...fields, best: true },
      }),
    ).toEqual(refused);

    // もう選んであるものは、4つあっても直せる
    const fourth = await find(request, 'fourth', section);
    const edit = await send(request, 'POST', {
      section,
      base: { id: fourth.id, version: fourth.version },
      fields: { ...fourth.fields, body: '直した' },
    });
    expect((await finish(request, edit.commit)).at(-1)).toBe('live');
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

  test('写真を、まとめて出し、直し、消せる', async ({ page }) => {
    const { request } = page;
    const section = 'photo';
    const set = [
      { title: '海', body: '1行目\n2行目', date: '2026-06-14', slug: 'sea' },
      { title: '"山": #', alt: '雪の山' },
      { title: '川' },
    ];
    const { status, body: sent } = await sendPhotos(request, await toForm(set));
    expect(status).toBe(200);
    const today = new Date(Date.now() + 9 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);
    expect(sent.map(({ id }: { id: string }) => id)).toEqual([
      'sea',
      today,
      `${today}-2`,
    ]);
    const [{ commit }] = sent;
    expect((await finish(request, commit)).at(-1)).toBe('live');
    for (const [index, { id }] of sent.entries()) {
      const { fields } = await find(request, id, section);
      expect(fields).toEqual(photo({ ...set[index], slug: id }));
    }
    // 返事が届かず、同じものをもう一度送っても、増えない
    const again = await sendPhotos(request, await toForm(set));
    expect(again.body).toEqual(sent);

    // 撮影日は、あとからでも直せる
    const river = await find(request, `${today}-2`, section);
    const { id, version } = river;
    const fields = { ...river.fields, title: '小川', date: '2026-01-02' };
    const edit = await send(request, 'POST', {
      section,
      fields,
      base: { id, version },
    });
    await finish(request, edit.commit);
    const edited = await find(request, id, section);
    expect(edited.fields).toEqual(fields);

    // 画像も一緒に消えるので、同じ名前がまた使える
    const gone = await send(request, 'DELETE', {
      section,
      base: {
        id: 'sea',
        version: (await find(request, 'sea', section)).version,
      },
    });
    expect((await finish(request, gone.commit)).at(-1)).toBe('live');
    expect(await find(request, 'sea', section)).toBeUndefined();
    const back = await sendPhotos(request, await toForm(set.slice(0, 1)));
    expect(back.body[0].id).toBe('sea');
    expect(back.body[0].commit).not.toBe(gone.commit);
    await finish(request, back.body[0].commit);
  });

  test('いまある写真は、開いて出し直しても中身が変わらない', async ({
    page,
  }) => {
    const { request } = page;
    const section = 'photo';
    const { id, version, fields } = await find(request, 'pond', section);
    expect(fields).toEqual(
      photo({
        title: '池',
        body: '風のない日でした。',
        alt: '空のうつった池',
        slug: 'pond',
      }),
    );
    const sent = await send(request, 'POST', {
      section,
      fields,
      base: { id, version },
    });
    await finish(request, sent.commit);
    expect((await find(request, id, section)).fields).toEqual(fields);
  });

  test('撮影情報の残った写真と、形の違う頼みは断る', async ({ page }) => {
    const { request } = page;
    const before = await list(request, 'photo');
    const small = { width: 60, height: 40 };
    for (const [form, refusal] of [
      [await toForm([{}], await phonePhoto(small)), 'bad-picture'],
      [await toForm([{}], Buffer.from('<svg/>')), 'bad-picture'],
      [await toForm([]), 'invalid'],
      [await toForm([{ title: '' }]), 'invalid'],
      [await toForm([{ slug: '../x' }]), 'invalid'],
      [await toForm([{ date: '昨日' }]), 'invalid'],
      [await toForm(Array(9).fill({})), 'invalid'],
    ] as const) {
      expect(await sendPhotos(request, form)).toEqual({
        status: 400,
        body: { refusal },
      });
    }
    const taken = await toForm([{ slug: 'same' }, { slug: 'same' }]);
    expect((await sendPhotos(request, taken)).body).toEqual({
      refusal: 'taken',
    });
    // 画像だけが同じ名前のときも、上書きしない
    const image = await toForm([{ slug: 'lake' }]);
    expect((await sendPhotos(request, image)).body).toEqual({
      refusal: 'taken',
    });
    const outside = await request.post('/api/photos', {
      multipart: await toForm([{}]),
      headers: { origin: 'https://example.com' },
    });
    expect(outside.status()).toBe(403);
    // 画像のない頼みで、新しい写真は作れない
    expect(
      await send(request, 'POST', { section: 'photo', fields: photo() }),
    ).toEqual({ status: 400, refusal: 'invalid' });
    expect(await list(request, 'photo')).toEqual(before);
  });

  test('画面から書いて公開すると、サイトに出たことが分かる', async ({
    page,
  }) => {
    await page.goto('/write/blog/');
    await page.getByRole('button', { name: '新しい記事' }).click();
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
