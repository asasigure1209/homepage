import { forOwner } from '../../../server/api';
import { Refused } from '../../../server/posts';
import { progressOf } from '../../../server/repository';

export const prerender = false;

export const GET = forOwner(async ({ url }) => {
  const commit = url.searchParams.get('commit') ?? '';
  if (!/^[0-9a-f]{40}$/.test(commit)) throw new Refused('invalid');
  return { progress: await progressOf(commit) };
});
