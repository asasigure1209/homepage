import type { APIRoute } from 'astro';

// 使い道は astro.config.mjs にある
export const GET: APIRoute = () => new Response(null, { status: 404 });
