import { fillImages, losers, unsentPictures } from './attach';
import { fetchPreview, publish, remove } from './client';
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
import { beforeMenu, closeDesk, makeSure, onMenu, showDesk } from './frame';
import { drawLists, loadPosts, posts } from './lists';
import { problem, say } from './notice';
import { loadPictures } from './pictures';
import {
  bodyMax,
  nameOf,
  pictureNames,
  PICTURES_MAX,
  sectionNames,
  today,
} from './post';
import { clearPreview, drawPreview, look, previewFrom } from './preview';
import { section } from './section';
import { closeSettings, openSettings } from './settings';
import { body, fillPaper, title } from './writing';

// 書く画面の入り口。一覧と書く所を行き来し、公開などの操作を受ける

const publishButton = find<HTMLButtonElement>('publish');

/* ---- 公開と、そのほかの操作 ---- */

publishButton.addEventListener('click', async () => {
  if (!opened) return;
  const { fields } = opened;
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
  const pictures = unsentPictures(fields.body);
  if (pictures.length > PICTURES_MAX) {
    look(false);
    problem(
      `一度に出せる新しい写真は${PICTURES_MAX}枚までです。いまは${pictures.length}枚あります。残りは、公開したあとに足せます。`,
    );
    return body.focus();
  }
  if (!fields.kind.trim()) {
    problem('分類を決めると、公開できます。');
    openSettings();
    return find('kind').focus();
  }
  const draft = opened;
  if (!(await mayDropPictures(draft, fields.body))) return;
  void send({
    set: [draft],
    removes: false,
    ask: async () => [
      await publish(section, draft.fields, draft.base, pictures),
    ],
    isOpen: () => opened === draft,
  });
});

/** サイトから消える写真を、ほかの下書きが使っていれば、先に確かめる */
async function mayDropPictures(draft: Draft, next: string) {
  const [other] = losers(draft, next);
  return (
    !other ||
    makeSure(
      `下書き「${nameOf(other)}」も、同じ写真を使っています`,
      'このまま進めると、写真がサイトから消えて、下書きを公開できなくなります。先に下書きを公開すると、写真は残ります。',
      'このまま進める',
    )
  );
}

const act = (id: string, work: (draft: Draft) => unknown) =>
  onMenu(id, () => opened && work(opened));

act('copy', async ({ fields }) => {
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
        `公開している${sectionNames[section]}は、そのまま残ります。`,
        '取り消す',
      )
    : await makeSure(
        'この下書きを捨てますか',
        'この端末から消えて、元には戻せません。',
        '捨てる',
      );
  if (!yes) return;
  dropDraft(draft.key);
  closeDesk();
});
act('remove', async (draft) => {
  const yes = await makeSure(
    `「${nameOf(draft)}」を削除しますか`,
    draft.updatedAt
      ? 'サイトから消えます。この端末の直しかけも消えます。'
      : 'サイトから消えます。',
    '削除する',
  );
  if (!yes || !(await mayDropPictures(draft, ''))) return;
  await send({
    set: [draft],
    removes: true,
    ask: async () => [await remove(section, draft.base!)],
    isOpen: () => opened === draft,
  });
});
beforeMenu(() => ({
  changed: Boolean(opened?.updatedAt),
  published: Boolean(opened?.base),
}));

/* ---- 画面の行き来 ---- */

/** URL の # のあとから、開く原稿を決める */
function wanted(): Draft | undefined {
  const [, type, id] = /^#(draft|post)-([\w-]+)$/.exec(location.hash) ?? [];
  if (type === 'draft') {
    if (opened?.key === id) return opened;
    const draft = drafts.get(id);
    return draft?.sent ? undefined : draft;
  }
  if (type !== 'post') return;
  const drafted = [...drafts.values()].find(({ base }) => base?.id === id);
  if (drafted) return drafted.sent ? undefined : drafted;
  const post = posts?.find((post) => post.id === id);
  return (
    post &&
    newDraft(section, post.fields, { id: post.id, version: post.version })
  );
}

function fillDesk() {
  if (!opened) return;
  fillPaper(opened.fields);
  publishButton.textContent = opened.base ? '変更を公開する' : '公開する';
}

/** 何も書いていない新しい原稿は、残さない */
function leave({ key, base, fields }: Draft) {
  if (!base && !fields.title.trim() && !fields.body.trim()) dropDraft(key);
}

function route() {
  const next = wanted();
  // 開いている原稿を、書いたものごと作り直さない
  if (next?.base && next.base.id === opened?.base?.id) return;
  if (next && next === opened) return;
  const left = opened;
  if (left) leave(left);
  setOpened(next);
  closeSettings();
  showDesk(Boolean(opened));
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

find('new').addEventListener('click', () => {
  const draft = newDraft(section);
  drafts.set(draft.key, draft);
  location.hash = `draft-${draft.key}`;
  route();
  // 押した流れのまま移ると、スマホのキーボードも一緒に出る
  title.focus();
});
addEventListener('hashchange', route);
/** 端末にある、記事の中の写真を読む */
const readPictures = async () =>
  section === 'blog' &&
  loadPictures((name) =>
    [...drafts.values()].some(({ fields }) =>
      pictureNames(fields.body).includes(name),
    ),
  );

onDraftsChanged(section, async (key) => {
  await readPictures();
  if (!opened) {
    drawLists();
    // 別のタブで、公開が終わったかもしれない
    if (!drafts.has(key)) void loadPosts();
  }
  if (opened?.key !== key) return;
  const changed = drafts.get(key);
  if (!changed || changed.sent) {
    return closeDesk();
  }
  setOpened(changed);
  fillDesk();
});

previewFrom(() => opened && fetchPreview(section, opened.fields), fillImages);

rememberDevice(true);
// 端末が空きを作るときに、下書きを消さないように頼む
void navigator.storage?.persist?.();
loadDrafts(section);
await readPictures();
route();
void loadPosts().then(() => {
  route();
  // 公開した記事の写真は、あとから届く
  drawPreview(0);
});
void follow();
