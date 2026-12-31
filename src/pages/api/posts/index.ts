import { forOwner, readBody } from '../../../server/api';
import { listPosts, publish, Refused, remove } from '../../../server/posts';
import { isPublishable, isSection, isVersion } from '../../../write/post';

export const prerender = false;

export const GET = forOwner(listPosts);

export const POST = forOwner(async (context) => {
  const { section, fields, base } = await readBody(context);
  if (!isSection(section)) throw new Refused('invalid');
  if (!isPublishable(section, fields)) throw new Refused('invalid');
  if (base !== undefined && !isVersion(base)) throw new Refused('invalid');
  return publish(section, fields, base);
});

export const DELETE = forOwner(async (context) => {
  const { section, base } = await readBody(context);
  if (!isSection(section)) throw new Refused('invalid');
  if (!isVersion(base)) throw new Refused('invalid');
  return remove(section, base);
});
