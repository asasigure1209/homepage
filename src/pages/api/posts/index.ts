import type { APIContext } from 'astro';
import { forOwner, parse, readBody, readPictures } from '../../../server/api';
import { listPosts, publish, Refused, remove } from '../../../server/posts';
import {
  isPublishable,
  isSection,
  isVersion,
  PICTURES_MAX,
} from '../../../write/post';

export const prerender = false;

export const GET = forOwner(async ({ url }) => {
  const section = url.searchParams.get('section');
  if (!isSection(section)) throw new Refused('invalid');
  return listPosts(section);
});

/** 出すものを JSON で受け取る。新しい写真の入った記事は、フォームの post（JSON）と picture（画像） */
export const POST = forOwner(async (context) => {
  const { post, pictures } = await readPost(context);
  const { section, fields, base } = post;
  if (!isSection(section)) throw new Refused('invalid');
  if (!isPublishable(section, fields)) throw new Refused('invalid');
  if (base !== undefined && !isVersion(base)) throw new Refused('invalid');
  return publish(section, fields, base, pictures);
});

export const DELETE = forOwner(async (context) => {
  const { section, base } = await readBody(context);
  if (!isSection(section)) throw new Refused('invalid');
  if (!isVersion(base)) throw new Refused('invalid');
  return remove(section, base);
});

async function readPost(context: APIContext) {
  const { request } = context;
  if (request.headers.get('content-type')?.startsWith('multipart/')) {
    const form = await request.formData().catch(() => undefined);
    if (!form || form.getAll('picture').length > PICTURES_MAX) {
      throw new Refused('invalid');
    }
    return {
      post: parse(form.get('post')),
      pictures: await readPictures(form),
    };
  }
  return { post: await readBody(context), pictures: [] };
}
