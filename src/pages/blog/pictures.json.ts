import type { APIRoute, ImageMetadata } from 'astro';
import { getImage } from 'astro:assets';

const files = import.meta.glob<ImageMetadata>(
  '../../content/blog/*.{webp,jpg,jpeg,png}',
  { eager: true, import: 'default' },
);

/** 書く画面が、公開している記事の写真を出すための一覧 */
export const GET: APIRoute = async () =>
  Response.json(
    Object.fromEntries(
      await Promise.all(
        Object.entries(files).map(async ([path, image]) => {
          const { src } = await getImage({ src: image, width: 960 });
          const { width, height } = image;
          const name = path.slice(path.lastIndexOf('/') + 1);
          return [name, { small: src, large: src, width, height }];
        }),
      ),
    ),
  );
