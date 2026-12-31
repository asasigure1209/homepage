import { saveDraft, type Draft } from './drafts';
import { problem, say } from './notice';
import type { Fields } from './post';
import { drawPreview } from './preview';
import { section } from './section';

/** 書いたことを、下書きに入れて残す */
export function keep(draft: Draft, patch: Partial<Fields>) {
  Object.assign(draft.fields, patch);
  draft.updatedAt = Date.now();
  const saved = saveDraft(draft);
  say(saved ? '保存しました' : '');
  if (!saved) {
    problem(
      section === 'photo'
        ? 'この端末に保存できません。閉じると消えるので、このまま公開してください。'
        : 'この端末に保存できません。閉じる前に、原稿をコピーしてください。',
    );
  }
  drawPreview();
}
