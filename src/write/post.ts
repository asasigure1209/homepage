import { artNames, type ArtName } from '../art/shapes.ts';

// 書く画面とサーバーの両方が使う、記事、お気に入り、写真の形

/** 書けるものの種類。src/content のフォルダと、URL の1つめの名前でもある */
export const sections = ['blog', 'favorites', 'photo'] as const;
export type Section = (typeof sections)[number];

/** 画面に出す、種類の名前 */
export const sectionNames: Record<Section, string> = {
  blog: '記事',
  favorites: 'お気に入り',
  photo: '写真',
};

/** 書く人が決めるもの */
export interface Fields {
  title: string;
  /** 記事の本文。お気に入りなら好きな理由、写真ならひとこと */
  body: string;
  /** 分類。写真にはない */
  kind: string;
  /** 記事だけが使う。空なら、本文の最初の段落から作る */
  description: string;
  /** トップに大きく出る絵 */
  art: ArtName;
  /**
   * YYYY-MM-DD。空なら、公開した日。公開したあとは変わらない。
   * 写真では撮影日で、空なら分からないまま出す。公開したあとも直せる
   */
  date: string;
  /** URL の名前。空なら、日付（写真なら公開した日）から作る。公開したあとは変わらない */
  slug: string;
  /** お気に入りだけが使う。「とくに好きなもの」にも出す */
  best: boolean;
  /** 写真だけが使う。写っているものの説明で、画像を見られない人に読み上げられる。空なら題名 */
  alt: string;
}

/** 公開しているものの、どの版か */
export interface Version {
  id: string;
  /** 開いたあとに、ほかの所で変わっていないかを確かめる印 */
  version: string;
}

export interface Post extends Version {
  fields: Fields;
}

/** 送った変更。commit で、どこまで進んだかを聞ける */
export interface Sent {
  id: string;
  commit: string;
}

/** 送った変更が、どこまで進んだか */
export type Progress = 'checking' | 'deploying' | 'live' | 'failed';

/** 断った理由 */
export type Refusal =
  | 'signed-out'
  | 'not-ready'
  | 'invalid'
  | 'no-image'
  | 'bad-picture'
  | 'taken'
  | 'too-many'
  | 'changed'
  | 'busy'
  | 'unreachable';

export const emptyFields: Fields = {
  title: '',
  body: '',
  kind: '',
  description: '',
  art: 'after-rain',
  date: '',
  slug: '',
  best: false,
  alt: '',
};

/** 「とくに好きなもの」に出せる数 */
export const BEST_MAX = 4;

/** 1回にまとめて出せる写真の数。記事の中の写真も同じ */
export const PICTURES_MAX = 8;
/** 写真の長い辺 */
export const PICTURE_SIDE_MAX = 1920;
/** 写真1枚の容量。Vercel が1回に受け取れるのは 4.5MB まで */
export const PICTURE_BYTES_MAX = 500_000;

/**
 * 記事に入れる写真のファイル名。中身から決まるので、同じ写真は同じ名前になる。
 * 公開する前に本文に書けて、もう一度送っても増えない
 */
export async function pictureName(
  bytes: Uint8Array<ArrayBuffer>,
  extension: 'webp' | 'jpg',
) {
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  const text = [...new Uint8Array(hash).subarray(0, 6)]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
  return `photo-${text}.${extension}`;
}

/** 書く画面で入れた写真の名前か。手で置いた画像は、別の名前になっている */
export const isPictureName = (name: string) =>
  /^photo-[0-9a-f]{12}\.(webp|jpg)$/.test(name);

/** 本文に書いてある、書く画面で入れた写真の名前 */
export const pictureNames = (body: string) => [
  ...new Set(body.match(/photo-[0-9a-f]{12}\.(webp|jpg)/g)),
];

/** body に書ける文字数 */
export const bodyMax: Record<Section, number> = {
  blog: 100_000,
  favorites: 1_000,
  photo: 1_000,
};

/** 画面に出す名前。題名がないこともある */
export const nameOf = ({ fields }: { fields: Fields }) =>
  fields.title.trim() || '無題';

/** 今日の日付（日本時間） */
export const today = () =>
  new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);

const idPattern = /^[a-z0-9]+(-[a-z0-9]+)*$/;

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const isText = (value: unknown, max: number): value is string =>
  typeof value === 'string' && value.length <= max;

const isFilled = (value: unknown, max: number) =>
  isText(value, max) && value.trim() !== '';

const isId = (value: unknown): value is string =>
  isText(value, 60) && idPattern.test(value);

const isDate = (value: unknown) =>
  isText(value, 10) &&
  /^\d{4}-\d\d-\d\d$/.test(value) &&
  !Number.isNaN(Date.parse(value));

export const isSection = (value: unknown): value is Section =>
  sections.includes(value as Section);

/** 送られてきたものが、公開できる形か */
export const isPublishable = (
  section: Section,
  value: unknown,
): value is Fields =>
  isObject(value) &&
  isFilled(value.title, 120) &&
  (section === 'photo'
    ? isText(value.body, bodyMax.photo) && isText(value.alt, 300)
    : isFilled(value.body, bodyMax[section]) && isFilled(value.kind, 20)) &&
  isText(value.description, 300) &&
  artNames.includes(value.art as ArtName) &&
  (value.date === '' || isDate(value.date)) &&
  (value.slug === '' || isId(value.slug)) &&
  typeof value.best === 'boolean';

export const isVersion = (value: unknown): value is Version =>
  isObject(value) && isId(value.id) && isText(value.version, 64);
