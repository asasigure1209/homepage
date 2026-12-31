import type { APIRoute } from 'astro';

// 画像はビルドのときに縮めておく。見る人の求めで縮め直す入り口（/_image）は使わないので、閉じる
export const GET: APIRoute = () => new Response(null, { status: 404 });
