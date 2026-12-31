import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, test } from './test';

const OWNER = 31458031;
const SESSION = '__Host-session';

const signInButton = (page: Page) =>
  page.getByRole('button', { name: 'GitHubでログイン' });
const signOutButton = (page: Page) =>
  page.getByRole('button', { name: 'ログアウト' });
const session = async (page: Page) =>
  (await page.context().cookies()).find(({ name }) => name === SESSION);

/** Playwright は、転送された先の通信を止められない。転送を、新しく開く形に変える */
async function openRedirectsAgain(page: Page) {
  await page.route('/api/auth/login', async (route) => {
    const response = await route.fetch({ maxRedirects: 0 });
    expect(response.status()).toBe(303);
    const { location, ...headers } = response.headers();
    await route.fulfill({
      status: 200,
      headers: { ...headers, 'content-type': 'text/html' },
      body: `<script>location.href = ${JSON.stringify(location)}</script>`,
    });
  });
}

/** GitHub の画面の代わり。開くとすぐ、answer が返す値を付けてサイトに戻す */
async function onGitHub(
  page: Page,
  answer: (asked: URLSearchParams) => Record<string, string>,
) {
  await openRedirectsAgain(page);
  await page.route('https://github.com/login/oauth/authorize?*', (route) => {
    const asked = new URL(route.request().url()).searchParams;
    const back = `http://localhost:4321/api/auth/callback?${new URLSearchParams(answer(asked))}`;
    return route.fulfill({
      contentType: 'text/html',
      body: `<script>location.href = ${JSON.stringify(back)}</script>`,
    });
  });
}

const approveAs = (id: number) => (asked: URLSearchParams) => ({
  code: `${id}.${asked.get('code_challenge')}`,
  state: asked.get('state')!,
});

async function signIn(page: Page) {
  await onGitHub(page, approveAs(OWNER));
  await page.goto('/write/');
  await signInButton(page).click();
  await expect(signOutButton(page)).toBeVisible();
}

test('本人はログインでき、開き直しても入ったままで、ログアウトできる', async ({
  page,
}) => {
  await signIn(page);
  await expect(page).toHaveURL('/write/');
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  const cookie = (await session(page))!;
  expect(cookie).toMatchObject({
    httpOnly: true,
    secure: true,
    sameSite: 'Lax',
    path: '/',
  });
  const days = (cookie.expires - Date.now() / 1000) / (24 * 60 * 60);
  expect(days).toBeGreaterThan(29.9);
  expect(days).toBeLessThanOrEqual(30);
  expect((await page.context().cookies()).map(({ name }) => name)).toEqual([
    SESSION,
  ]);

  await page.reload();
  await signOutButton(page).click();
  await expect(signInButton(page)).toBeVisible();
  expect(await session(page)).toBeUndefined();
});

const refusals = [
  {
    name: '別の人',
    answer: approveAs(OWNER + 1),
    says: 'このアカウントでは入れません。',
  },
  {
    name: 'GitHub の画面で取りやめた人',
    answer: (asked: URLSearchParams) => ({
      error: 'access_denied',
      state: asked.get('state')!,
    }),
    says: 'ログインを取りやめました。',
  },
  {
    name: '別のブラウザで始めたログインの続き',
    answer: (asked: URLSearchParams) => ({
      ...approveAs(OWNER)(asked),
      state: 'x'.repeat(43),
    }),
    says: 'ログインできませんでした。もう一度お試しください。',
  },
  {
    name: '横取りした code を使う人',
    answer: (asked: URLSearchParams) => ({
      code: `${OWNER}.someone-elses-challenge`,
      state: asked.get('state')!,
    }),
    says: 'ログインできませんでした。もう一度お試しください。',
  },
  {
    name: 'GitHub が止まっているとき',
    answer: approveAs(500),
    says: 'ログインできませんでした。もう一度お試しください。',
  },
];

for (const { name, answer, says } of refusals) {
  test(`入れない: ${name}`, async ({ page }) => {
    await onGitHub(page, answer);
    await page.goto('/write/');
    await signInButton(page).click();
    await expect(page.getByRole('alert')).toHaveText(says);
    await expect(signInButton(page)).toBeVisible();
    expect(await session(page)).toBeUndefined();
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  });
}

test('入れない: Cookie を書き換えた人と、ログインの途中の Cookie を使い回す人', async ({
  page,
}) => {
  await signIn(page);
  const cookie = (await session(page))!;
  const changed = cookie.value.startsWith('A') ? 'B' : 'A';
  await page
    .context()
    .addCookies([{ ...cookie, value: changed + cookie.value.slice(1) }]);
  await page.goto('/write/');
  await expect(signInButton(page)).toBeVisible();

  // ログインの途中の Cookie は、誰でも受け取れる
  await page.unrouteAll();
  await openRedirectsAgain(page);
  await page.route('https://github.com/**', (route) =>
    route.fulfill({ body: '' }),
  );
  await signInButton(page).click();
  await page.waitForURL('https://github.com/**');
  const login = (await page.context().cookies()).find(
    ({ name }) => name === '__Host-login',
  )!;
  await page.context().addCookies([{ ...cookie, value: login.value }]);
  await page.goto('/write/');
  await expect(signInButton(page)).toBeVisible();
});

test('ほかのサイトからは、ログインもログアウトも始められない', async ({
  request,
}) => {
  for (const path of ['/api/auth/login', '/api/auth/logout']) {
    const response = await request.post(path, {
      headers: { origin: 'https://example.com' },
      form: {},
      maxRedirects: 0,
    });
    expect(response.status(), path).toBe(403);
    expect(response.headers()['set-cookie'], path).toBeUndefined();
  }
});
