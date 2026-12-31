import { follow, send } from './delivery';
import { rememberDevice } from './device';
import { find } from './dom';
import {
  drafts,
  dropDraft,
  loadDrafts,
  newDraft,
  onDraftsChanged,
  opened,
  setOpened,
  type Draft,
} from './drafts';
import { toFile } from './file';
import { drawLists, loadPosts, posts } from './lists';
import { problem, say } from './notice';
import {
  bodyMax,
  isSection,
  nameOf,
  sectionNames,
  sections,
  today,
  type Section,
} from './post';
import { clearPreview, drawPreview, look } from './preview';
import { closeSettings, openSettings } from './settings';
import { body, fillPaper, title } from './writing';

// 書く画面の入り口。一覧と書く所を行き来し、公開などの操作を受ける

const desk = find('desk');
const page = document.querySelector<HTMLElement>('.page')!;
const publishButton = find<HTMLButtonElement>('publish');

/* ---- 公開と、そのほかの操作 ---- */

publishButton.addEventListener('click', () => {
  if (!opened) return;
  const { section, fields } = opened;
  const missing = [title, body].find((input) => !input.value.trim());
  if (missing) {
    look(false);
    problem(`${missing.ariaLabel}がまだありません。`);
    return missing.focus();
  }
  const max = bodyMax[section];
  if (fields.body.length > max) {
    look(false);
    problem(
      `${body.ariaLabel}は${max.toLocaleString()}字までです。いまは${fields.body.length.toLocaleString()}字あります。`,
    );
    return body.focus();
  }
  if (!fields.kind.trim()) {
    problem('分類を決めると、公開できます。');
    openSettings();
    return find('kind').focus();
  }
  void send(opened, false);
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
    if (opened) void work(opened);
  });

act('copy', async ({ section, fields }) => {
  try {
    await navigator.clipboard.writeText(
      // お気に入りのファイルは、改行が記号になっていて、貼り戻せない
      section === 'blog'
        ? toFile(section, fields, fields.date || today())
        : `${fields.title}\n\n${fields.body}`,
    );
    say('原稿をコピーしました');
  } catch {
    problem(
      `コピーできませんでした。${body.ariaLabel}を長押しして選んでください。`,
    );
  }
});
act('discard', async (draft) => {
  const yes = draft.base
    ? await makeSure(
        '直した所を取り消しますか',
        `公開している${sectionNames[draft.section]}は、そのまま残ります。`,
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
    `「${nameOf(draft)}」を削除しますか`,
    draft.updatedAt
      ? 'サイトから消えます。この端末の直しかけも消えます。'
      : 'サイトから消えます。',
    '削除する',
  );
  if (yes) await send(draft, true);
});
more.addEventListener('beforetoggle', () => {
  const changed = Boolean(opened?.updatedAt);
  const discard = find('discard');
  discard.textContent = opened?.base ? '変更を取り消す' : '下書きを捨てる';
  discard.hidden = !changed;
  find('remove').hidden = !opened?.base;
});

/* ---- 画面の行き来 ---- */

/** URL の # のあとから、開く原稿を決める */
function wanted(): Draft | undefined {
  const [, type, id] = /^#([a-z]+)-([\w-]+)$/.exec(location.hash) ?? [];
  if (type === 'draft') {
    if (opened?.key === id) return opened;
    const draft = drafts.get(id);
    return draft?.sent ? undefined : draft;
  }
  if (!isSection(type)) return;
  const drafted = [...drafts.values()].find(
    ({ section, base }) => section === type && base?.id === id,
  );
  if (drafted) return drafted.sent ? undefined : drafted;
  const post = posts?.find((post) => post.section === type && post.id === id);
  return (
    post && newDraft(type, post.fields, { id: post.id, version: post.version })
  );
}

function fillDesk() {
  if (!opened) return;
  fillPaper(opened);
  const name = sectionNames[opened.section];
  publishButton.textContent = opened.base ? '変更を公開する' : '公開する';
  find('settings').textContent = `${name}の設定`;
  find('remove').textContent = `${name}を削除する`;
}

/** 何も書いていない新しい原稿は、残さない */
function leave({ key, base, fields }: Draft) {
  if (!base && !fields.title.trim() && !fields.body.trim()) dropDraft(key);
}

function route() {
  const next = wanted();
  // 開いている原稿を、書いたものごと作り直さない
  if (
    next?.base &&
    next.base.id === opened?.base?.id &&
    next.section === opened.section
  ) {
    return;
  }
  if (next && next === opened) return;
  const left = opened;
  if (left) leave(left);
  setOpened(next);
  desk.inert = false;
  closeSettings();
  page.hidden = Boolean(opened);
  desk.hidden = !opened;
  problem();
  say('');
  if (!opened) {
    drawLists();
    // 書いている間に、別の所で変わったかもしれない
    if (left) void loadPosts();
    return;
  }
  look(false);
  fillDesk();
  body.scrollTop = 0;
  clearPreview();
  drawPreview(0);
}

function start(section: Section) {
  find('new-menu').hidePopover();
  const draft = newDraft(section);
  drafts.set(draft.key, draft);
  location.hash = `draft-${draft.key}`;
  route();
  // 押した流れのまま移ると、スマホのキーボードも一緒に出る
  title.focus();
}
for (const section of sections) {
  find(`new-${section}`).addEventListener('click', () => start(section));
}
find('back').addEventListener('click', () => {
  location.hash = '';
});
addEventListener('hashchange', route);
onDraftsChanged((key) => {
  if (!opened) {
    drawLists();
    // 別のタブで、公開が終わったかもしれない
    if (!drafts.has(key)) void loadPosts();
  }
  if (opened?.key !== key) return;
  const changed = drafts.get(key);
  if (!changed || changed.sent) {
    location.hash = '';
    return;
  }
  setOpened(changed);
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
