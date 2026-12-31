import type { APIRoute } from 'astro';
import { config, startLogin } from '../../../server/auth';

export const prerender = false;

export const POST: APIRoute = ({ cookies, redirect }) =>
  config
    ? redirect(startLogin(cookies, config), 303)
    : new Response(null, { status: 503 });
