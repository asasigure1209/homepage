import type { APIContext, APIRoute } from 'astro';
import type { Refusal } from '../write/post';
import { isOwner } from './auth';
import { Refused } from './posts';
import { canSave } from './repository';

const statuses: Record<Refusal, number> = {
  'signed-out': 401,
  'not-ready': 503,
  invalid: 400,
  'no-image': 400,
  'bad-picture': 400,
  taken: 409,
  'too-many': 409,
  changed: 409,
  busy: 409,
  unreachable: 502,
};

const answer = (body: unknown, status = 200) =>
  Response.json(body, {
    status,
    headers: { 'cache-control': 'private, no-store' },
  });

const refuse = (reason: Refusal) =>
  answer({ refusal: reason }, statuses[reason]);

/** 本人だけが使える、書く画面のための入り口。work が返したものを JSON で返す */
export const forOwner =
  (work: (context: APIContext) => Promise<unknown>): APIRoute =>
  async (context) => {
    const { cookies, request, url } = context;
    if (!isOwner(cookies)) return refuse('signed-out');
    // Astro がほかのサイトからの送信を断るのは、フォームのときだけ
    if (
      request.method !== 'GET' &&
      request.headers.get('origin') !== url.origin
    ) {
      return refuse('invalid');
    }
    if (!canSave) return refuse('not-ready');
    try {
      return answer(await work(context));
    } catch (error) {
      if (error instanceof Refused) return refuse(error.reason);
      console.error(error);
      return refuse('unreachable');
    }
  };

/** 送られてきた JSON。読めなければ断る */
export async function readBody({ request }: APIContext) {
  const body: unknown = await request.json().catch(() => undefined);
  if (typeof body !== 'object' || body === null) throw new Refused('invalid');
  return body as Record<string, unknown>;
}
