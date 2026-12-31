import type { APIRoute } from 'astro';
import { config, finishLogin } from '../../../server/auth';

export const prerender = false;

export const GET: APIRoute = async ({ cookies, redirect, url }) => {
  if (!config) return new Response(null, { status: 503 });
  const result = await finishLogin(cookies, url.searchParams, config);
  return redirect(result === 'ok' ? '/write/' : `/write/?login=${result}`, 303);
};
