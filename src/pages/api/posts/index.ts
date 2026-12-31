import { forOwner, readBody } from '../../../server/api';
import { listPosts, publish, Refused, remove } from '../../../server/posts';
import { isPublishable, isVersion } from '../../../write/post';

export const prerender = false;

export const GET = forOwner(listPosts);

export const POST = forOwner(async (context) => {
  const { fields, base } = await readBody(context);
  if (!isPublishable(fields)) throw new Refused('invalid');
  if (base !== undefined && !isVersion(base)) throw new Refused('invalid');
  return publish(fields, base);
});

export const DELETE = forOwner(async (context) => {
  const { base } = await readBody(context);
  if (!isVersion(base)) throw new Refused('invalid');
  return remove(base);
});
