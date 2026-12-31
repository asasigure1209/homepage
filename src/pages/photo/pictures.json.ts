import type { APIRoute } from 'astro';
import { getImage } from 'astro:assets';
import { getEntries } from '../../site';

/** 書く画面が、公開している写真を出すための一覧 */
export const GET: APIRoute = async () => {
  const photos = await getEntries('photo');
  return Response.json(
    Object.fromEntries(
      await Promise.all(
        photos.map(async ({ id, data: { image } }) => {
          const [small, large] = await Promise.all(
            [320, 960].map((width) => getImage({ src: image, width })),
          );
          const { width, height } = image;
          return [id, { small: small.src, large: large.src, width, height }];
        }),
      ),
    ),
  );
};
