import type { Fields, Sent, Version } from './post';
import { emptyFields } from './post';

// 下書きは、書いている端末の中（localStorage）にだけ置く

export interface Draft {
  key: string;
  fields: Fields;
  /** 最後に書いた時刻。まだ何も書いていなければ 0 */
  updatedAt: number;
  /** 公開している記事を直しているとき、その記事 */
  base?: Version;
  /** 公開か削除を頼んで、終わるのを待っているとき */
  sent?: Sent & { removes: boolean; at: number };
}

const PREFIX = 'asasigure:draft:';

export const drafts = new Map<string, Draft>();

function read(text: string | null): Draft | undefined {
  try {
    const draft = JSON.parse(text ?? '') as Draft;
    // 項目があとから増えても、前に書いた下書きを開けるようにする
    return { ...draft, fields: { ...emptyFields, ...draft.fields } };
  } catch {
    return;
  }
}

/** 端末にあるものを、すべて読み直す */
export function loadDrafts() {
  drafts.clear();
  try {
    for (const name of Object.keys(localStorage)) {
      if (!name.startsWith(PREFIX)) continue;
      const draft = read(localStorage.getItem(name));
      if (draft) drafts.set(draft.key, draft);
    }
  } catch {
    // 保存を禁じた端末。書くことはできるので、save が知らせる
  }
}

/** 別のタブで下書きが変わったら知らせる */
export function onDraftsChanged(listen: (key: string) => void) {
  addEventListener('storage', ({ key }) => {
    if (!key?.startsWith(PREFIX)) return;
    loadDrafts();
    listen(key.slice(PREFIX.length));
  });
}

/** 端末に残せたかを返す */
export function saveDraft(draft: Draft): boolean {
  drafts.set(draft.key, draft);
  try {
    localStorage.setItem(PREFIX + draft.key, JSON.stringify(draft));
    return true;
  } catch {
    return false;
  }
}

export function dropDraft(key: string) {
  drafts.delete(key);
  try {
    localStorage.removeItem(PREFIX + key);
  } catch {
    // 保存を禁じた端末には、もともと残っていない
  }
}

/** まだ残していない、新しい下書き */
export const newDraft = (fields = emptyFields, base?: Version): Draft => ({
  key: crypto.randomUUID(),
  fields: { ...fields },
  updatedAt: 0,
  base,
});
