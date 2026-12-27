import { getCollection, type CollectionKey } from 'astro:content';
import { PUBLISHED } from 'astro:env/server';

/** 新しい順。公開したあとは見本を含まない */
export async function getEntries<Name extends CollectionKey>(name: Name) {
  const entries = await getCollection(
    name,
    ({ data }) => !(PUBLISHED && data.sample),
  );
  return entries
    .map((entry) => ({ ...entry, href: `/${name}/${entry.id}/` }))
    .sort(
      (a, b) =>
        b.data.date.getTime() - a.data.date.getTime() ||
        a.id.localeCompare(b.id),
    );
}

const sections = [
  {
    name: 'blog',
    label: 'ブログ',
    note: '考えたこと',
    d: 'M4 20h4L18.5 9.5a2.8 2.8 0 0 0-4-4L4 16v4M13.5 6.5l4 4',
  },
  {
    name: 'favorites',
    label: 'お気に入り',
    note: '好きなもの',
    d: 'M4 5.6h13v10a4.5 4.5 0 0 1-4.5 4.5h-4A4.5 4.5 0 0 1 4 15.6zM17 9.1h1a3 3 0 0 1 0 6h-1',
  },
  {
    name: 'photo',
    label: '写真',
    note: '撮った景色',
    d: 'M15 8h.01M3 6a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3zM3 16l5-5c.9-.9 2.1-.9 3 0l5 5M14 14l1-1c.9-.9 2.1-.9 3 0l3 3',
  },
] as const;

/** 中身があるものだけを返す */
export async function getSections() {
  const all = await Promise.all(
    sections.map(async (section, desk) => ({
      ...section,
      href: `/${section.name}/`,
      /** 入り口の机の絵の、左から何番目が見えるか */
      desk,
      entries: await getEntries(section.name),
    })),
  );
  return all.filter(({ entries }) => entries.length > 0);
}

/** 同じ写真だと示す名前。ページを移るときに、その写真が次の画面へ広がる */
export const photoName = (id: string) => `view-transition-name: photo-${id}`;

// Markdown の日付は世界標準時の0時として読まれるので、同じ時間帯で書き出す
const day = (options: Intl.DateTimeFormatOptions) => {
  const format = new Intl.DateTimeFormat('ja-JP', {
    ...options,
    timeZone: 'UTC',
  });
  return (date: Date) => format.format(date);
};
/** 2026年12月26日 */
export const fullDate = day({ dateStyle: 'long' });
/** 12月26日 */
export const shortDate = day({ month: 'long', day: 'numeric' });
