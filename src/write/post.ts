import { artNames, type ArtName } from '../art/shapes';

// 書く画面とサーバーの両方が使う、記事の形

/** 書く人が決めるもの */
export interface Fields {
  title: string;
  body: string;
  /** 分類 */
  kind: string;
  /** 空なら、本文の最初の段落から作る */
  description: string;
  /** トップに大きく出る絵 */
  art: ArtName;
  /** YYYY-MM-DD。空なら、公開した日。公開したあとは変わらない */
  date: string;
  /** URL の名前。空なら、日付から作る。公開したあとは変わらない */
  slug: string;
}

/** 公開している記事の、どの版か */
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
  | 'taken'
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

/** 送られてきたものが、公開できる記事か */
export const isPublishable = (value: unknown): value is Fields =>
  isObject(value) &&
  isFilled(value.title, 120) &&
  isFilled(value.body, 100_000) &&
  isFilled(value.kind, 20) &&
  isText(value.description, 300) &&
  artNames.includes(value.art as ArtName) &&
  (value.date === '' || isDate(value.date)) &&
  (value.slug === '' || isId(value.slug));

export const isVersion = (value: unknown): value is Version =>
  isObject(value) && isId(value.id) && isText(value.version, 64);
