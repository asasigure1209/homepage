import {
  fetchPosts,
  fetchPreview,
  fetchProgress,
  publish,
  RefusedByServer,
  remove,
} from './client';
import { rememberDevice } from './device';
import {
  drafts,
  dropDraft,
  loadDrafts,
  newDraft,
  onDraftsChanged,
  saveDraft,
  type Draft,
} from './drafts';
import { describe, toFile } from './file';
import { today, type Fields, type Post, type Refusal } from './post';
import {
  afterEnter,
  firstParagraph,
  insertLink,
  toggleAround,
  toggleCode,
  toggleLines,
  type Selection,
} from './text';

const find = <T extends HTMLElement>(id: string) =>
  document.getElementById(id) as T;
const make = (tag: string, className: string, text: string) => {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
};

const desk = find('desk');
const page = document.querySelector<HTMLElement>('.page')!;
const title = find<HTMLInputElement>('title');
const body = find<HTMLTextAreaElement>('body');
const preview = find<HTMLIFrameElement>('preview');
const settings = find<HTMLDialogElement>('settings-dialog');
const publishButton = find<HTMLButtonElement>('publish');

/** 公開している記事。まだ読めていなければ undefined */
let posts: Post[] | undefined;
/** 次に、公開の進みを聞く予定 */
let following: ReturnType<typeof setTimeout>;
/** 開いている原稿 */
let open: Draft | undefined;

const named = ({ fields }: { fields: Fields }) => fields.title.trim() || '無題';

const refusals: Record<Refusal, string> = {
  'signed-out':
    'ログインが切れました。書いたものは、この端末に残っています。ログインし直すと、続けられます。',
  'not-ready': 'GitHubに保存する鍵が、まだ入っていません。',
  invalid: '公開できない内容が入っています。「記事の設定」を見直してください。',
  taken:
    'そのURLの名前は、もう使われています。「記事の設定」で変えてください。',
  changed:
    'この記事は、開いたあとに別の所で変わっています。上書きしないように、公開を止めました。原稿をコピーして変更を取り消し、もう一度開いてください。',
  busy: 'ひとつ前の公開が、まだ終わっていません。終わってから、もう一度押してください。',
  unreachable: 'つながりませんでした。少し待って、もう一度お試しください。',
};
const reasonOf = (error: unknown): Refusal => {
  if (error instanceof RefusedByServer) return error.reason;
  throw error;
};

/* ---- 一覧 ---- */

const minute = 60_000;

function when(time: number) {
  const date = new Date(time);
  const clock = `${date.getHours()}:${String(date.getMinutes()).padStart(2, '0')}`;
  return date.toDateString() === new Date().toDateString()
    ? `今日 ${clock}`
    : `${date.getMonth() + 1}月${date.getDate()}日 ${clock}`;
}

function row(
  href: string | undefined,
  item: { fields: Fields },
  caption: string,
) {
  const line = document.createElement('li');
  const link = make(href ? 'a' : 'div', 'row', '');
  if (href) link.setAttribute('href', href);
  link.append(
    make('p', 'heading', named(item)),
    make('p', 'body sig-soft one-line', firstParagraph(item.fields.body)),
    make('p', 'caption sig-muted', caption),
  );
  line.append(link);
  return line;
}

function fill(id: string, rows: HTMLElement[]) {
  const list = find(id);
  list.replaceChildren(...rows);
  if (id !== 'posts') list.closest('section')!.hidden = !rows.length;
}

function drawLists() {
  const all = [...drafts.values()]
    .filter(({ sent, updatedAt }) => sent || updatedAt)
    .sort((a, b) => b.updatedAt - a.updatedAt);
  fill(
    'sent',
    all
      .filter(({ sent }) => sent)
      .map((draft) =>
        row(
          undefined,
          draft,
          `${draft.sent!.removes ? 'サイトから消しています' : '検査しています'}（数分かかります）`,
        ),
      ),
  );
  fill(
    'drafts',
    all
      .filter(({ sent }) => !sent)
      .map((draft) =>
        row(
          `#draft-${draft.key}`,
          draft,
          `${when(draft.updatedAt)}${draft.base ? '・公開した記事の直しかけ' : ''}`,
        ),
      ),
  );
  const drafted = new Set(all.map(({ base, sent }) => base?.id ?? sent?.id));
  fill(
    'posts',
    (posts ?? [])
      .filter(({ id }) => !drafted.has(id))
      .map((post) =>
        row(
          `#post-${post.id}`,
          post,
          `${post.fields.date.replaceAll('-', '/')}・${post.fields.kind}`,
        ),
      ),
  );
  const state = find('posts-state');
  if (posts) state.textContent = posts.length ? '' : 'まだありません';
  state.hidden = !state.textContent;
}

async function loadPosts() {
  try {
    posts = await fetchPosts();
  } catch (error) {
    const reason = reasonOf(error);
    find('posts-state').textContent = refusals[reason];
    if (reason === 'signed-out') news(refusals[reason], signIn);
  }
  drawLists();
}

const signIn = { href: '/write/', label: 'ログインし直す' };

function news(text: string, link?: { href: string; label: string }) {
  const box = find('news');
  box.replaceChildren(make('p', 'body', text));
  if (link) {
    const anchor = make('a', 'body', link.label);
    anchor.setAttribute('href', link.href);
    box.append(anchor);
  }
  box.hidden = false;
}

/* ---- 書く ---- */

function change(patch: Partial<Fields>) {
  if (!open) return;
  Object.assign(open.fields, patch);
  open.updatedAt = Date.now();
  const saved = saveDraft(open);
  find('state').textContent = saved ? '保存しました' : '';
  if (!saved)
    problem('この端末に保存できません。閉じる前に、原稿をコピーしてください。');
  drawPreview();
}

/** ひとつ前に戻すための控え。文字を入れ直すと、ブラウザの「元に戻す」が効かなくなる */
let past: Selection[] = [];
const current = (): Selection => ({
  value: body.value,
  start: body.selectionStart,
  end: body.selectionEnd,
});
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

function edit(work: (selection: Selection) => Selection) {
  remember();
  put(work(current()));
  remember();
}

function undo() {
  while (past.at(-1)?.value === body.value) past.pop();
  const before = past.at(-1);
  if (before) put(before);
  else remember();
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
];
find('tools').append(
  ...tools.map(([name, work]) => {
    const button = make('button', 'body', name) as HTMLButtonElement;
    button.type = 'button';
    // 押しても、本文からカーソルを離さない。離すと、スマホのキーボードが閉じる
    button.addEventListener('pointerdown', (event) => event.preventDefault());
    button.addEventListener('mousedown', (event) => event.preventDefault());
    button.addEventListener('click', work);
    return button;
  }),
);

let pause: ReturnType<typeof setTimeout>;
body.addEventListener('input', (event) => {
  const { inputType, isComposing } = event as InputEvent;
  if (
    !isComposing &&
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
  if (event.inputType !== 'historyUndo') return;
  event.preventDefault();
  undo();
});
body.addEventListener('keydown', (event) => {
  if (event.isComposing || !(event.metaKey || event.ctrlKey)) return;
  const key = event.key.toLowerCase();
  const work = {
    b: () => edit(bold),
    k: () => edit(insertLink),
    z: undo,
  }[key];
  if (!work || event.shiftKey) return;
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

/* ---- 見た目の確認 ---- */

const wide = matchMedia('(min-width: 900px)');
const isLooking = () => wide.matches || 'looking' in desk.dataset;
let asked = 0;
let previewFailed = false;
let later: ReturnType<typeof setTimeout>;

function drawPreview(delay = 600) {
  if (!isLooking()) return;
  clearTimeout(later);
  later = setTimeout(async () => {
    const order = ++asked;
    let html;
    try {
      html = await fetchPreview(open!.fields);
    } catch (error) {
      if (order !== asked) return;
      problem(refusals[reasonOf(error)], error);
      previewFailed = true;
      return;
    }
    // 先に頼んだものが、あとから届くことがある
    if (order !== asked) return;
    if (previewFailed) problem();
    previewFailed = false;
    showPreview(html);
  }, delay);
}

const theme = () => document.documentElement.dataset.theme;

/** 書き替わった所だけを入れ替える。ページごと読み直すと、読んでいた位置が戻ってしまう */
function showPreview(html: string) {
  const shown = preview.contentDocument?.querySelector('main');
  const next = new DOMParser().parseFromString(html, 'text/html');
  if (shown) {
    shown.replaceWith(next.querySelector('main')!);
    preview.contentDocument!.documentElement.dataset.theme = theme();
    return;
  }
  // 中のスクリプトは動かない。明るさは、ここで決めておく
  next.documentElement.dataset.theme = theme();
  // 記事のリンクは、別のタブで開く
  next.head.insertAdjacentHTML('afterbegin', '<base target="_blank">');
  preview.srcdoc = `<!doctype html>${next.documentElement.outerHTML}`;
}

function look(on: boolean) {
  desk.toggleAttribute('data-looking', on);
  if (on) drawPreview(0);
}
find('look').addEventListener('click', () => look(true));
find('write').addEventListener('click', () => look(false));
wide.addEventListener('change', () => open && drawPreview(0));

/* ---- 記事の設定 ---- */

const inputs = {
  kind: find<HTMLInputElement>('kind'),
  description: find<HTMLTextAreaElement>('description'),
  art: find<HTMLSelectElement>('art'),
  date: find<HTMLInputElement>('date'),
  slug: find<HTMLInputElement>('slug'),
};

function drawKinds() {
  const used = (posts ?? []).map(({ fields }) => fields.kind);
  const names = new Set([...used, '暮らし', '散歩', 'デザイン', '開発']);
  find('kinds').replaceChildren(
    ...[...names].filter(Boolean).map((name) => {
      const button = make('button', 'body', name) as HTMLButtonElement;
      button.type = 'button';
      button.ariaPressed = String(name === inputs.kind.value.trim());
      button.addEventListener('click', () => {
        inputs.kind.value = name;
        change({ kind: name });
        drawKinds();
      });
      return button;
    }),
  );
}

function openSettings() {
  if (!open) return;
  const { fields, base } = open;
  for (const [name, input] of Object.entries(inputs)) {
    input.value = fields[name as keyof typeof inputs];
  }
  inputs.description.placeholder = describe({ ...fields, description: '' });
  inputs.date.max = today();
  for (const field of settings.querySelectorAll<HTMLElement>('[data-new]')) {
    field.hidden = Boolean(base);
  }
  drawKinds();
  settings.showModal();
}
find('settings').addEventListener('click', openSettings);
for (const [name, input] of Object.entries(inputs)) {
  input.addEventListener('input', () => {
    if (name !== 'slug') change({ [name]: input.value });
    if (name === 'kind') drawKinds();
  });
}
// 打っている途中で直すと、ハイフンが打てない
inputs.slug.addEventListener('change', () => {
  inputs.slug.value = inputs.slug.value
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  change({ slug: inputs.slug.value });
});

/* ---- 公開と、そのほかの操作 ---- */

function problem(text?: string, error?: unknown) {
  const box = find('problem');
  box.hidden = !text;
  box.querySelector('p')!.textContent = text ?? '';
  box.querySelector('form')!.hidden = !(
    error instanceof RefusedByServer && error.reason === 'signed-out'
  );
}

async function send(draft: Draft, removes: boolean) {
  const { fields, base } = draft;
  publishButton.disabled = true;
  find('state').textContent = '送っています';
  problem();
  try {
    const sent = removes ? await remove(base!) : await publish(fields, base);
    draft.sent = { ...sent, removes, at: Date.now() };
    saveDraft(draft);
    if (open === draft) location.hash = '';
    else drawLists();
    clearTimeout(following);
    following = setTimeout(follow, 10_000);
  } catch (error) {
    problem(refusals[reasonOf(error)], error);
    find('state').textContent = '';
  } finally {
    publishButton.disabled = false;
  }
}

publishButton.addEventListener('click', () => {
  if (!open) return;
  const { fields } = open;
  const missing = [title, body].find((input) => !input.value.trim());
  if (missing) {
    look(false);
    problem(`${missing.ariaLabel}がまだありません。`);
    return missing.focus();
  }
  if (!fields.kind.trim()) {
    problem('分類を決めると、公開できます。');
    openSettings();
    return inputs.kind.focus();
  }
  void send(open, false);
});

const sure = find<HTMLDialogElement>('sure');
/** 元に戻せない操作の前に、1回だけ確かめる */
function makeSure(name: string, note: string, yes: string) {
  find('sure-name').textContent = name;
  find('sure-note').textContent = note;
  find('sure-yes').textContent = yes;
  sure.returnValue = '';
  sure.showModal();
  find('sure-no').focus();
  return new Promise<boolean>((resolve) => {
    sure.addEventListener('close', () => resolve(sure.returnValue === 'yes'), {
      once: true,
    });
  });
}

const more = find('more');
const act = (id: string, work: (draft: Draft) => unknown) =>
  find(id).addEventListener('click', () => {
    more.hidePopover();
    if (open) void work(open);
  });

act('copy', async ({ fields }) => {
  try {
    await navigator.clipboard.writeText(toFile(fields, fields.date || today()));
    find('state').textContent = '原稿をコピーしました';
  } catch {
    problem('コピーできませんでした。本文を長押しして選んでください。');
  }
});
act('discard', async (draft) => {
  const yes = draft.base
    ? await makeSure(
        '直した所を取り消しますか',
        '公開している記事は、そのまま残ります。',
        '取り消す',
      )
    : await makeSure(
        'この下書きを捨てますか',
        'この端末から消えて、元には戻せません。',
        '捨てる',
      );
  if (!yes) return;
  dropDraft(draft.key);
  location.hash = '';
});
act('remove', async (draft) => {
  const yes = await makeSure(
    `「${named(draft)}」を削除しますか`,
    draft.updatedAt
      ? 'サイトから消えます。この端末の直しかけも消えます。'
      : 'サイトから消えます。',
    '削除する',
  );
  if (yes) await send(draft, true);
});
more.addEventListener('beforetoggle', () => {
  const changed = Boolean(open?.updatedAt);
  const discard = find('discard');
  discard.textContent = open?.base ? '変更を取り消す' : '下書きを捨てる';
  discard.hidden = !changed;
  find('remove').hidden = !open?.base;
});

/* ---- 頼んだ公開が、どこまで進んだか ---- */

/** 終わるまで、ときどき聞く。画面を閉じても、次に開いたときに続きから聞く */
async function follow() {
  clearTimeout(following);
  for (const draft of [...drafts.values()]) {
    if (draft.sent) await followOne(draft, draft.sent);
  }
  if ([...drafts.values()].some(({ sent }) => sent)) {
    following = setTimeout(follow, 10_000);
  }
}

async function followOne(draft: Draft, sent: NonNullable<Draft['sent']>) {
  let progress;
  try {
    progress = await fetchProgress(sent.commit);
  } catch (error) {
    const reason = reasonOf(error);
    if (reason === 'signed-out') news(refusals[reason], signIn);
  }
  const name = `「${named(draft)}」`;
  if (progress === 'live') {
    dropDraft(draft.key);
    if (sent.removes) news(`${name}を削除しました。`);
    else {
      news(`${name}を公開しました。`, {
        href: `/blog/${sent.id}/`,
        label: '記事を見る',
      });
    }
    return loadPosts();
  }
  const late = Date.now() - sent.at > 30 * minute;
  if (progress !== 'failed' && !late) return;

  const what = sent.removes ? '削除' : '公開';
  delete draft.sent;
  // 何も直さずに削除だけを頼んだものは、下書きにしない
  if (draft.updatedAt) saveDraft(draft);
  else dropDraft(draft.key);
  news(
    progress === 'failed'
      ? `${name}を${what}できませんでした。書いたものは残っています。もう一度試してもだめなら、サイトの中へのリンクが切れていないかを見てください。`
      : `${name}の${what}を、時間内に確かめられませんでした。サイトを見て、変わっていなければ、もう一度お試しください。`,
  );
  drawLists();
}

/* ---- 画面の行き来 ---- */

/** URL の # のあとから、開く原稿を決める */
function wanted(): Draft | undefined {
  const [, type, id] = /^#(draft|post)-([\w-]+)$/.exec(location.hash) ?? [];
  if (type === 'draft') {
    if (open?.key === id) return open;
    const draft = drafts.get(id);
    return draft?.sent ? undefined : draft;
  }
  if (type !== 'post') return;
  const drafted = [...drafts.values()].find(({ base }) => base?.id === id);
  if (drafted) return drafted.sent ? undefined : drafted;
  const post = posts?.find((post) => post.id === id);
  return post && newDraft(post.fields, { id: post.id, version: post.version });
}

function fillDesk() {
  if (!open) return;
  title.value = open.fields.title;
  body.value = open.fields.body;
  publishButton.textContent = open.base ? '変更を公開する' : '公開する';
  past = [];
  remember();
}

/** 何も書いていない新しい原稿は、残さない */
function leave({ key, base, fields }: Draft) {
  if (!base && !fields.title.trim() && !fields.body.trim()) dropDraft(key);
}

function route() {
  const next = wanted();
  // 開いている原稿を、書いたものごと作り直さない
  if (next?.base && next.base.id === open?.base?.id) return;
  if (next && next === open) return;
  if (open) leave(open);
  open = next;
  if (settings.open) settings.close();
  page.hidden = Boolean(open);
  desk.hidden = !open;
  problem();
  find('state').textContent = '';
  if (!open) return drawLists();
  look(false);
  fillDesk();
  body.scrollTop = 0;
  preview.contentDocument?.querySelector('main')?.replaceChildren();
  drawPreview(0);
}

find('new').addEventListener('click', () => {
  const draft = newDraft();
  drafts.set(draft.key, draft);
  location.hash = `draft-${draft.key}`;
  route();
  // 押した流れのまま移ると、スマホのキーボードも一緒に出る
  title.focus();
});
find('back').addEventListener('click', () => {
  location.hash = '';
});
addEventListener('hashchange', route);
onDraftsChanged((key) => {
  if (open?.key !== key) return open || drawLists();
  const changed = drafts.get(key);
  if (!changed || changed.sent) {
    location.hash = '';
    return;
  }
  open = changed;
  fillDesk();
});

// キーボードが出ている間は、残りの高さに合わせる
if (window.visualViewport) {
  const view = window.visualViewport;
  const fit = () =>
    document.documentElement.style.setProperty(
      '--visible-height',
      `${view.height}px`,
    );
  view.addEventListener('resize', fit);
  fit();
}

rememberDevice(true);
// 端末が空きを作るときに、下書きを消さないように頼む
void navigator.storage?.persist?.();
loadDrafts();
route();
void loadPosts().then(route);
void follow();
