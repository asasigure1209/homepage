import { createHash } from 'node:crypto';

interface App {
  clientId: string;
  clientSecret: string;
}

/** GitHub の「この人としてログインしますか」の画面 */
export function authorizeUrl(app: App, state: string, verifier: string) {
  const url = new URL('https://github.com/login/oauth/authorize');
  url.search = new URLSearchParams({
    client_id: app.clientId,
    state,
    code_challenge: createHash('sha256').update(verifier).digest('base64url'),
    code_challenge_method: 'S256',
  }).toString();
  return url.href;
}

async function ask(url: string, init: RequestInit) {
  const response = await fetch(url, {
    ...init,
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`${url} が ${response.status} を返した`);
  return response.json();
}

/** ログインした人の、GitHub の利用者番号。受け取ったトークンは、ここで捨てる */
export async function userIdFor(
  app: App,
  code: string,
  verifier: string,
): Promise<number> {
  const { access_token: token, error } = await ask(
    'https://github.com/login/oauth/access_token',
    {
      method: 'POST',
      headers: { accept: 'application/json' },
      body: new URLSearchParams({
        client_id: app.clientId,
        client_secret: app.clientSecret,
        code,
        code_verifier: verifier,
      }),
    },
  );
  if (!token) throw new Error(`GitHub がトークンを出さなかった: ${error}`);

  const { id } = await ask('https://api.github.com/user', {
    headers: {
      accept: 'application/vnd.github+json',
      authorization: `Bearer ${token}`,
      'user-agent': 'asasigure.com',
      'x-github-api-version': '2022-11-28',
    },
  });
  return id;
}
