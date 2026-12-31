import { find, make } from './dom';
import { opened } from './drafts';
import { keep } from './keep';
import type { Fields } from './post';
import { section } from './section';
import {
  afterEnter,
  insertLink,
  toggleAround,
  toggleCode,
  toggleLines,
  type Selection,
} from './text';

// 題名と本文を書く所と、書式のボタン

export const title = find<HTMLInputElement>('title');
export const body = find<HTMLTextAreaElement>('body');

/** 好きな理由は、書式のない文 */
const isMarkdown = section === 'blog';

/** 書いたことを、開いている原稿に入れて残す */
export function change(patch: Partial<Fields>) {
  if (opened) keep(opened, patch);
}

/** ひとつ前に戻すための控え。文字を入れ直すと、ブラウザの「元に戻す」が効かなくなる */
let past: Selection[] = [];
/** 戻しすぎたときに、やり直すための控え */
let undone: Selection[] = [];
export const current = (): Selection => ({
  value: body.value,
  start: body.selectionStart,
  end: body.selectionEnd,
});
/** 窓を開いて閉じると、カーソルが先頭に戻る。離れたときの所に置き直す */
let left: Selection | undefined;
body.addEventListener('blur', () => (left = current()));
export function restoreCaret() {
  if (left?.value === body.value) body.setSelectionRange(left.start, left.end);
  left = undefined;
}
document.addEventListener('close', restoreCaret, true);
function remember() {
  if (past.at(-1)?.value !== body.value) past.push(current());
  if (past.length > 200) past.shift();
}

const mirror = document.createElement('div');
mirror.ariaHidden = 'true';
document.body.append(mirror);

/** カーソルの行が画面の外なら、見える所まで動かす */
function showCaret() {
  const style = getComputedStyle(body);
  mirror.style.cssText = `position:absolute;visibility:hidden;top:0;left:0;white-space:pre-wrap;overflow-wrap:break-word;box-sizing:border-box;width:${body.clientWidth}px;padding:${style.padding};padding-bottom:0;font:${style.font};line-height:${style.lineHeight};word-break:${style.wordBreak}`;
  mirror.textContent = `${body.value.slice(0, body.selectionEnd)}\u200b`;
  const bottom = mirror.offsetHeight;
  const line = parseFloat(style.lineHeight);
  mirror.textContent = '';
  if (bottom > body.scrollTop + body.clientHeight) {
    body.scrollTop = bottom - body.clientHeight + line;
  } else if (bottom - line < body.scrollTop) {
    body.scrollTop = Math.max(0, bottom - line * 2);
  }
}

function put({ value, start, end }: Selection) {
  const top = body.scrollTop;
  body.value = value;
  body.focus({ preventScroll: true });
  body.setSelectionRange(start, end);
  body.scrollTop = top;
  showCaret();
  change({ body: value });
}

/** 本文を書き替える。「元に戻す」で戻せる */
export function edit(work: (selection: Selection) => Selection) {
  remember();
  undone = [];
  put(work(current()));
  remember();
}

function undo() {
  const before = past.findLastIndex(({ value }) => value !== body.value);
  if (before < 0) return;
  undone.push(current());
  past.length = before + 1;
  put(past[before]);
}

function redo() {
  const next = undone.pop();
  if (!next) return;
  past.push(next);
  put(next);
}

const heading = (selection: Selection) => toggleLines(selection, '## ');
const bold = (selection: Selection) => toggleAround(selection, '**', '太字');
const tools: [string, () => void][] = [
  ['見出し', () => edit(heading)],
  ['箇条書き', () => edit((selection) => toggleLines(selection, '- '))],
  ['太字', () => edit(bold)],
  ['リンク', () => edit(insertLink)],
  ['引用', () => edit((selection) => toggleLines(selection, '> '))],
  ['コード', () => edit(toggleCode)],
  ['元に戻す', undo],
  ['やり直す', redo],
];
export function toolButton(name: string, work: () => void) {
  const button = make('button', 'body', name) as HTMLButtonElement;
  button.type = 'button';
  // 押しても、本文からカーソルを離さない。離すと、スマホのキーボードが閉じる
  button.addEventListener('pointerdown', (event) => event.preventDefault());
  button.addEventListener('mousedown', (event) => event.preventDefault());
  button.addEventListener('click', work);
  return button;
}
find('tools').append(...tools.map(([name, work]) => toolButton(name, work)));

let pause: ReturnType<typeof setTimeout>;
body.addEventListener('input', (event) => {
  const { inputType, isComposing } = event as InputEvent;
  undone = [];
  if (
    !isComposing &&
    isMarkdown &&
    /^insert(LineBreak|Paragraph)$/.test(inputType) &&
    body.selectionStart === body.selectionEnd
  ) {
    const next = afterEnter(body.value, body.selectionStart);
    if (next) {
      remember();
      return put(next);
    }
  }
  change({ body: body.value });
  clearTimeout(pause);
  pause = setTimeout(remember, 500);
});
body.addEventListener('beforeinput', (event) => {
  const work = { historyUndo: undo, historyRedo: redo }[event.inputType];
  if (!work) return;
  event.preventDefault();
  work();
});
body.addEventListener('keydown', (event) => {
  if (event.isComposing || !(event.metaKey || event.ctrlKey)) return;
  const key = event.key.toLowerCase();
  if (key !== 'z' && !isMarkdown) return;
  const work = {
    b: () => edit(bold),
    k: () => edit(insertLink),
    z: event.shiftKey ? redo : undo,
  }[key];
  if (!work || (event.shiftKey && key !== 'z')) return;
  event.preventDefault();
  work();
});
title.addEventListener('input', () => change({ title: title.value }));
title.addEventListener('keydown', (event) => {
  // Safari は、変換を決めた Enter を、変換のあとに送ってくる。見分けられるのは 229 だけ
  if (event.key !== 'Enter' || event.isComposing || event.keyCode === 229) {
    return;
  }
  event.preventDefault();
  body.focus();
});

/** 開いた原稿を、書く所に出す */
export function fillPaper(fields: Fields) {
  title.value = fields.title;
  body.value = fields.body;
  past = [];
  undone = [];
  remember();
}
