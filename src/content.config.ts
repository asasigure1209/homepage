import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { defineCollection } from 'astro:content';
import { artNames } from './art/shapes';

const base = z.object({
  title: z.string(),
  date: z.coerce.date(),
  /** 記事の書き出し、好きな理由、写真のひとこと。一覧には1行目だけを出す */
  description: z.string(),
  /** 見本。公開すると、どのページにも出なくなる */
  sample: z.boolean().default(false),
});

const entry = base.extend({
  kind: z.string(),
  art: z.enum(artNames).default('after-rain'),
});

export const collections = {
  blog: defineCollection({
    loader: glob({ base: './src/content/blog', pattern: '*.md' }),
    schema: entry,
  }),
  favorites: defineCollection({
    loader: glob({ base: './src/content/favorites', pattern: '*.md' }),
    schema: entry.extend({
      /** 「とくに好きなもの」に大きく出す。4つまで */
      best: z.boolean().default(false),
    }),
  }),
  photo: defineCollection({
    loader: glob({ base: './src/content/photo', pattern: '*.md' }),
    schema: ({ image }) =>
      base.extend({
        /** 撮影日。分からなければ書かない */
        date: base.shape.date.optional(),
        image: image(),
        /** 写っているものの説明。画像を見られない人に読み上げられる */
        alt: z.string(),
      }),
  }),
};
