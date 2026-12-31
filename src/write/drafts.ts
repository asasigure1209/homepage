import type { Fields, Section, Sent, Version } from './post';
import { emptyFields } from './post';

// 下書きは、書いている端末の中（localStorage）にだけ置く

export interface Draft {
  key: string;
  section: Section;
  fields: Fields;
  /** 最後に書いた時刻。まだ何も書いていなければ 0 */
  updatedAt: number;
  /** 公開しているものを直しているとき、その版 */
  base?: Version;
  /** 公開か削除を頼んで、終わるのを待っているとき。その間は書き直せない */
  sent?: Delivery;
}

/** サーバーへの頼み */
export interface Delivery {
  removes: boolean;
  /** 頼んだ時刻 */
  at: number;
  /** サーバーの返事。まだなければ、送っている途中か、返事の前に画面が閉じた */
  answer?: Sent;
}

const PREFIX = 'asasigure:draft:';

/** 開いているページの種類の下書き */
export const drafts = new Map<string, Draft>();
/** 画面で開いている原稿 */
export let opened: Draft | undefined;
export const setOpened = (draft: Draft | undefined) => {
  opened = draft;
};
/** 端末に残せず、画面だけが持っているもの */
const unsaved = new Set<string>();
addEventListener('beforeunload', (event) => {
  if (unsaved.size) event.preventDefault();
});

function read(text: string | null): Draft | undefined {
  try {
    const draft = JSON.parse(text ?? '') as Draft;
    // 項目があとから増えても、前に書いた下書きを開けるようにする。
    // section がないのは、記事しか書けなかったころの下書き
    return {
      ...draft,
      section: draft.section ?? 'blog',
      fields: { ...emptyFields, ...draft.fields },
    };
  } catch {
    return;
  }
}

/** 端末にある、その種類の下書き */
export function storedDrafts(section: Section): Draft[] {
  try {
    return Object.keys(localStorage)
      .filter((name) => name.startsWith(PREFIX))
      .map((name) => read(localStorage.getItem(name)))
      .filter((draft) => draft?.section === section) as Draft[];
  } catch {
    // 保存を禁じた端末。書くことはできるので、saveDraft が知らせる
    return [];
  }
}

/** 端末にあるものを、すべて読み直す */
export function loadDrafts(section: Section) {
  for (const key of drafts.keys()) if (!unsaved.has(key)) drafts.delete(key);
  for (const draft of storedDrafts(section)) {
    if (!unsaved.has(draft.key)) drafts.set(draft.key, draft);
  }
}

/** ほかのタブが変えたあとの、いまの下書き */
export function freshDraft(key: string): Draft | undefined {
  if (unsaved.has(key)) return drafts.get(key);
  const draft = read(localStorage.getItem(PREFIX + key));
  if (draft) drafts.set(key, draft);
  else drafts.delete(key);
  return draft;
}

/** 別のタブで、同じ種類の下書きが変わったら知らせる */
export function onDraftsChanged(
  section: Section,
  listen: (key: string) => void,
) {
  addEventListener('storage', ({ key, oldValue, newValue }) => {
    if (!key?.startsWith(PREFIX)) return;
    if (read(newValue ?? oldValue)?.section !== section) return;
    loadDrafts(section);
    listen(key.slice(PREFIX.length));
  });
}

/** 端末に残せたかを返す */
export function saveDraft(draft: Draft): boolean {
  drafts.set(draft.key, draft);
  try {
    localStorage.setItem(PREFIX + draft.key, JSON.stringify(draft));
    unsaved.delete(draft.key);
    return true;
  } catch {
    unsaved.add(draft.key);
    return false;
  }
}

export function dropDraft(key: string) {
  drafts.delete(key);
  unsaved.delete(key);
  try {
    localStorage.removeItem(PREFIX + key);
  } catch {
    // 保存を禁じた端末には、もともと残っていない
  }
}

/** 頼みをやめて、また書き直せるようにする */
export function giveBack(draft: Draft) {
  delete draft.sent;
  // 何も直さずに削除だけを頼んだものは、下書きにしない
  if (draft.updatedAt) saveDraft(draft);
  else dropDraft(draft.key);
}

/** まだ残していない、新しい下書き */
export const newDraft = (
  section: Section,
  fields = emptyFields,
  base?: Version,
): Draft => ({
  key: crypto.randomUUID(),
  section,
  fields: { ...fields },
  updatedAt: 0,
  base,
});
