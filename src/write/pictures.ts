import { section } from './section';
import type { Shrunk } from './shrink';

// まだ出していない写真の画像。localStorage には入りきらないので、IndexedDB に置く。
// 題名や本文は、drafts.ts が持つ。key は、写真のページでは下書きと同じ、記事の中の写真ではファイル名

export interface Picture extends Pick<Shrunk, 'blob' | 'width' | 'height'> {
  key: string;
  /** 足した時刻。並べる順に使う */
  at: number;
  /** どの下書きも使っていないと、はじめて分かった時刻 */
  unusedSince?: number;
}

/** 画面に出せる画像 */
export interface Shown {
  small: string;
  large: string;
  width: number;
  height: number;
}

const STORE = 'pictures';
const DAY = 24 * 60 * 60 * 1000;

const pictures = new Map<string, Picture & Shown>();
/** 端末に残せず、画面だけが持っているもの */
const unsaved = new Set<string>();
addEventListener('beforeunload', (event) => {
  if (unsaved.size) event.preventDefault();
});

const done = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

let opening: Promise<IDBDatabase> | undefined;
async function store(mode: IDBTransactionMode) {
  opening ??= new Promise((resolve, reject) => {
    const request = indexedDB.open('asasigure', 1);
    request.onupgradeneeded = () =>
      request.result.createObjectStore(STORE, { keyPath: 'key' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return (await opening).transaction(STORE, mode).objectStore(STORE);
}

function show(picture: Picture) {
  if (pictures.has(picture.key)) return;
  const url = URL.createObjectURL(picture.blob);
  pictures.set(picture.key, { ...picture, small: url, large: url });
}

/** 写真のページと記事は、同じ所に置く。もう一方のものには触らない */
const isMine = ({ key }: Picture) => key.includes('.') === (section === 'blog');

export const pictureOf = (key: string) => pictures.get(key);

/** 足した順に並べる。画像のないものは、そのまま */
export const byAdded = (a: { key: string }, b: { key: string }) =>
  (pictureOf(a.key)?.at ?? 0) - (pictureOf(b.key)?.at ?? 0);

/** 端末にある画像を読む。どの下書きも使わなくなったものは、元に戻せるように、1日おいて片づける */
export async function loadPictures(inUse: (key: string) => boolean) {
  try {
    const all: Picture[] = await done((await store('readonly')).getAll());
    for (const picture of all.filter(isMine)) {
      const { unusedSince, ...rest } = picture;
      const used = inUse(picture.key);
      if (!used && unusedSince && Date.now() - unusedSince > DAY) {
        (await store('readwrite')).delete(picture.key);
        continue;
      }
      show(rest);
      if (used && unusedSince) (await store('readwrite')).put(rest);
      if (!used && !unusedSince) {
        (await store('readwrite')).put({ ...rest, unusedSince: Date.now() });
      }
    }
  } catch {
    // 保存を禁じた端末。写真を足したときに、知らせる
  }
}

/** 端末に残せたかを返す */
export async function savePicture(picture: Picture): Promise<boolean> {
  show(picture);
  try {
    const { transaction } = (await store('readwrite')).put(picture);
    // 書けたように見えても、空きが足りないと、最後に取り消される
    await new Promise((resolve, reject) => {
      transaction!.oncomplete = resolve;
      transaction!.onabort = () => reject(transaction!.error);
    });
    return true;
  } catch {
    unsaved.add(picture.key);
    return false;
  }
}

/** もう使わない画像を、画面から消す。端末のものは loadPictures が片づける */
export function forgetPicture(key: string) {
  const picture = pictures.get(key);
  if (picture) URL.revokeObjectURL(picture.small);
  pictures.delete(key);
  unsaved.delete(key);
}

/** 公開している写真の画像。写真のページなら id ごと、記事の中の写真ならファイル名ごと */
let published: Record<string, Shown> = {};
/** 公開しているものの一覧を読めたか。読めないうちは、ないとは言えない */
export let knowsPublished = false;

export async function loadPublished() {
  try {
    const response = await fetch(`/${section}/pictures.json`, {
      cache: 'no-cache',
    });
    if (!response.ok) return;
    published = await response.json();
    knowsPublished = true;
  } catch {
    // 画像がなくても、題名などは直せる
  }
}

export const publishedPicture = (id: string): Shown | undefined =>
  Object.hasOwn(published, id) ? published[id] : undefined;
