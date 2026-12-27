import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { defineCollection } from 'astro:content';
import { artNames } from './art/shapes';

const entry = z.object({
  title: z.string(),
  date: z.coerce.date(),
  kind: z.string(),
  /** 記事の書き出しか、好きな理由。一覧には1行目だけを出す */
  description: z.string(),
  art: z.enum(artNames).default('after-rain'),
  /** 見本。公開すると、どのページにも出なくなる */
  sample: z.boolean().default(false),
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
};
