import type { AstroCookies, AstroCookieSetOptions } from 'astro';
import {
  GITHUB_CLIENT_ID,
  GITHUB_CLIENT_SECRET,
  SESSION_SECRET,
} from 'astro:env/server';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { authorizeUrl, userIdFor } from './github';
import { seal, unseal } from './seal';

/** 本人の GitHub の利用者番号。名前と違い、変わることも、人の手に渡ることもない */
const OWNER_ID = 31458031;

const MINUTE = 60;
const DAY = 24 * 60 * MINUTE;

const SESSION = '__Host-session';
const LOGIN = '__Host-login';

// __Host- の Cookie は、https・このドメインだけ・path=/ でないと、ブラウザが受け取らない。
// strict にすると、GitHub から戻ってきたときに送られない
const options: AstroCookieSetOptions = {
  httpOnly: true,
  path: '/',
  sameSite: 'lax',
  secure: true,
};

/** 鍵がそろっているときだけ、ログインを出せる。試し用の環境には鍵を置かない */
export const config =
  GITHUB_CLIENT_ID && GITHUB_CLIENT_SECRET && SESSION_SECRET
    ? {
        app: { clientId: GITHUB_CLIENT_ID, clientSecret: GITHUB_CLIENT_SECRET },
        secret: SESSION_SECRET,
      }
    : undefined;

type Config = NonNullable<typeof config>;

/** 本人だけの画面は、どこにも控えを残さず、ほかのサイトの中に埋め込ませない */
export function keepPrivate(headers: Headers) {
  headers.set('cache-control', 'private, no-store');
  headers.set('content-security-policy', "frame-ancestors 'none'");
}

/** 本人でない人を、ログインのある入り口に送る */
export function toEntrance() {
  const headers = new Headers({ location: '/write/' });
  keepPrivate(headers);
  return new Response(null, { status: 302, headers });
}

export function isOwner(cookies: AstroCookies): boolean {
  if (!config) return false;
  const sealed = cookies.get(SESSION)?.value;
  return unseal(sealed, 'session', config.secret) === OWNER_ID;
}

/** ログインを始める。行き先（GitHub）を返す */
export function startLogin(cookies: AstroCookies, { app, secret }: Config) {
  const state = randomBytes(32).toString('base64url');
  const verifier = randomBytes(32).toString('base64url');
  const seconds = 10 * MINUTE;
  cookies.set(LOGIN, seal({ state, verifier }, seconds, 'login', secret), {
    ...options,
    maxAge: seconds,
  });
  return authorizeUrl(app, state, verifier);
}

export type LoginResult = 'ok' | 'cancelled' | 'stranger' | 'failed';

/** GitHub から戻ってきた人を確かめ、本人ならログイン済みにする */
export async function finishLogin(
  cookies: AstroCookies,
  query: URLSearchParams,
  { app, secret }: Config,
): Promise<LoginResult> {
  const login = unseal(cookies.get(LOGIN)?.value, 'login', secret) as
    { state: string; verifier: string } | undefined;
  cookies.delete(LOGIN, options);

  // このブラウザで始めたログインの続きでなければ、受け付けない
  if (!login || !same(login.state, query.get('state') ?? '')) return 'failed';
  if (query.get('error') === 'access_denied') return 'cancelled';
  const code = query.get('code');
  if (!code) {
    console.error(`GitHub が code を出さなかった: ${query.get('error')}`);
    return 'failed';
  }

  let id;
  try {
    id = await userIdFor(app, code, login.verifier);
  } catch (error) {
    console.error(error);
    return 'failed';
  }
  if (id !== OWNER_ID) return 'stranger';

  const seconds = 30 * DAY;
  cookies.set(SESSION, seal(id, seconds, 'session', secret), {
    ...options,
    maxAge: seconds,
  });
  return 'ok';
}

export function logout(cookies: AstroCookies) {
  cookies.delete(SESSION, options);
}

function same(a: string, b: string) {
  const [x, y] = [Buffer.from(a), Buffer.from(b)];
  return x.length === y.length && timingSafeEqual(x, y);
}
