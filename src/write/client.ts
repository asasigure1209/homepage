import type {
  Fields,
  Post,
  Progress,
  Refusal,
  Section,
  Sent,
  Version,
} from './post';

// 書く画面から、サーバーに頼む

export class RefusedByServer extends Error {
  constructor(readonly reason: Refusal) {
    super(reason);
  }
}

async function ask(path: string, method = 'GET', body?: unknown) {
  let response, text;
  try {
    response = await fetch(path, {
      method,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(60_000),
    });
    // 返事の途中で切れることもある
    text = await response.text();
  } catch {
    throw new RefusedByServer('unreachable');
  }
  if (response.ok) return text;
  if (response.status === 401) throw new RefusedByServer('signed-out');
  throw new RefusedByServer(parse<{ refusal: Refusal }>(text).refusal);
}

function parse<T>(text: string): T {
  try {
    return JSON.parse(text);
  } catch {
    throw new RefusedByServer('unreachable');
  }
}

const answer = async <T>(...asked: Parameters<typeof ask>): Promise<T> =>
  parse(await ask(...asked));

export const fetchPosts = (section: Section) =>
  answer<Post[]>(`/api/posts?section=${section}`);

export const publish = (section: Section, fields: Fields, base?: Version) =>
  answer<Sent>('/api/posts', 'POST', { section, fields, base });

export const remove = (section: Section, base: Version) =>
  answer<Sent>('/api/posts', 'DELETE', { section, base });

export const fetchProgress = async (commit: string) =>
  (await answer<{ progress: Progress }>(`/api/posts/progress?commit=${commit}`))
    .progress;

/** 公開したときと同じ見た目のページ */
export const fetchPreview = (section: Section, fields: Fields) =>
  ask('/write/preview', 'POST', { section, fields });
