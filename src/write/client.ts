import type { Fields, Post, Progress, Refusal, Sent, Version } from './post';

// 書く画面から、サーバーに頼む

export class RefusedByServer extends Error {
  constructor(readonly reason: Refusal) {
    super(reason);
  }
}

async function ask(path: string, method = 'GET', body?: unknown) {
  let response;
  try {
    response = await fetch(path, {
      method,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(60_000),
    });
  } catch {
    throw new RefusedByServer('unreachable');
  }
  if (response.ok) return response;
  if (response.status === 401) throw new RefusedByServer('signed-out');
  const { refusal } = await response.json().catch(() => ({}));
  throw new RefusedByServer(refusal ?? 'unreachable');
}

const answer = async <T>(...asked: Parameters<typeof ask>): Promise<T> =>
  (await ask(...asked)).json();

export const fetchPosts = () => answer<Post[]>('/api/posts');

export const publish = (fields: Fields, base?: Version) =>
  answer<Sent>('/api/posts', 'POST', { fields, base });

export const remove = (base: Version) =>
  answer<Sent>('/api/posts', 'DELETE', { base });

export const fetchProgress = async (commit: string) =>
  (await answer<{ progress: Progress }>(`/api/posts/progress?commit=${commit}`))
    .progress;

/** 公開したときと同じ見た目のページ */
export const fetchPreview = async (fields: Fields) =>
  (await ask('/write/preview', 'POST', fields)).text();
