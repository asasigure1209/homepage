import { artNames, type ArtName } from '../art/shapes';

// 書く画面とサーバーの両方が使う、記事とお気に入りの形

/** 書けるものの種類。src/content のフォルダと、URL の1つめの名前でもある */
export const sections = ['blog', 'favorites'] as const;
export type Section = (typeof sections)[number];

/** 画面に出す、種類の名前 */
export const sectionNames: Record<Section, string> = {
  blog: '記事',
  favorites: 'お気に入り',
};

/** 書く人が決めるもの */
export interface Fields {
  title: string;
  /** 記事の本文。お気に入りなら、好きな理由 */
  body: string;
  /** 分類 */
  kind: string;
  /** 記事だけが使う。空なら、本文の最初の段落から作る */
  description: string;
  /** トップに大きく出る絵 */
  art: ArtName;
  /** YYYY-MM-DD。空なら、公開した日。公開したあとは変わらない */
  date: string;
  /** URL の名前。空なら、日付から作る。公開したあとは変わらない */
  slug: string;
  /** お気に入りだけが使う。「とくに好きなもの」にも出す */
  best: boolean;
}

/** 公開しているものの、どの版か */
export interface Version {
  id: string;
  /** 開いたあとに、ほかの所で変わっていないかを確かめる印 */
  version: string;
}

export interface Post extends Version {
  section: Section;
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
};

/** 「とくに好きなもの」に出せる数 */
export const BEST_MAX = 4;

/** body に書ける文字数 */
export const bodyMax: Record<Section, number> = {
  blog: 100_000,
  favorites: 1_000,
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
  isFilled(value.body, bodyMax[section]) &&
  isFilled(value.kind, 20) &&
  isText(value.description, 300) &&
  artNames.includes(value.art as ArtName) &&
  (value.date === '' || isDate(value.date)) &&
  (value.slug === '' || isId(value.slug)) &&
  typeof value.best === 'boolean';

export const isVersion = (value: unknown): value is Version =>
  isObject(value) && isId(value.id) && isText(value.version, 64);
