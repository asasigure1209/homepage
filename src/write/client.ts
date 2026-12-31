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
  const isForm = body instanceof FormData;
  let response, text;
  try {
    response = await fetch(path, {
      method,
      // フォームの content-type は、ブラウザが付ける
      headers: isForm ? {} : { 'content-type': 'application/json' },
      body: isForm ? body : JSON.stringify(body),
      // 写真は、電波が弱いと時間がかかる
      signal: AbortSignal.timeout(isForm ? 180_000 : 60_000),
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

/** pictures は、記事の本文に新しく入れた写真 */
export function publish(
  section: Section,
  fields: Fields,
  base?: Version,
  pictures: Blob[] = [],
) {
  const post = { section, fields, base };
  if (!pictures.length) return answer<Sent>('/api/posts', 'POST', post);
  const form = new FormData();
  form.append('post', JSON.stringify(post));
  for (const picture of pictures) form.append('picture', picture);
  return answer<Sent>('/api/posts', 'POST', form);
}

/** 新しい写真を、1回でまとめて出す */
export function publishPhotos(photos: { fields: Fields; picture: Blob }[]) {
  const form = new FormData();
  for (const { fields, picture } of photos) {
    form.append('fields', JSON.stringify(fields));
    form.append('picture', picture);
  }
  return answer<Sent[]>('/api/photos', 'POST', form);
}

export const remove = (section: Section, base: Version) =>
  answer<Sent>('/api/posts', 'DELETE', { section, base });

export const fetchProgress = async (commit: string) =>
  (await answer<{ progress: Progress }>(`/api/posts/progress?commit=${commit}`))
    .progress;

/** 公開したときと同じ見た目のページ */
export const fetchPreview = (section: Section, fields: Fields) =>
  ask('/write/preview', 'POST', { section, fields });

export interface PhotoToShow {
  fields: Fields;
  width: number;
  height: number;
}

export const fetchPhotoPreview = (photos: PhotoToShow[]) =>
  ask('/write/preview', 'POST', { section: 'photo', photos });
