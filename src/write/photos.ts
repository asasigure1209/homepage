import { fetchPhotoPreview, publish, publishPhotos, remove } from './client';
import { follow, send } from './delivery';
import { rememberDevice } from './device';
import { find } from './dom';
import {
  drafts,
  dropDraft,
  loadDrafts,
  newDraft,
  onDraftsChanged,
  saveDraft,
  setOpened,
  type Draft,
} from './drafts';
import { beforeMenu, closeDesk, makeSure, onMenu, showDesk } from './frame';
import { keep } from './keep';
import { drawLists, loadPosts, posts } from './lists';
import { news, problem, say } from './notice';
import {
  bodyMax,
  emptyFields,
  nameOf,
  PICTURES_MAX,
  type Fields,
} from './post';
import {
  byAdded,
  forgetPicture,
  loadPictures,
  pictureOf,
  publishedPicture,
  savePicture,
} from './pictures';
import { clearPreview, drawPreview, look, previewFrom } from './preview';
import { section } from './section';
import { shrink } from './shrink';
import { toSlug } from './text';

// 写真を書く画面の入り口。新しい写真はまとめて、公開した写真は1枚ずつ開く

const cards = find('cards');
const template = find<HTMLTemplateElement>('card');
const publishButton = find<HTMLButtonElement>('publish');
const pick = find<HTMLInputElement>('pick');
const adders = [find<HTMLButtonElement>('new'), find<HTMLButtonElement>('add')];

/** 書く所に出している写真 */
let shown: Draft[] = [];
const isNew = () => shown.length > 0 && !shown[0].base;

/** まだ出していない新しい写真。足した順 */
const newPhotos = () =>
  [...drafts.values()].filter(({ base, sent }) => !base && !sent).sort(byAdded);
/** 1回に出せる分だけを開く。公開できずに戻ったものと合わせて、多くなることがある */
const nextPhotos = () => newPhotos().slice(0, PICTURES_MAX);

const imageOf = ({ key, base }: Draft) =>
  base ? publishedPicture(base.id) : pictureOf(key);

/* ---- 写真を足す ---- */

for (const button of adders) {
  button.addEventListener('click', () => pick.click());
}
pick.addEventListener('change', () => {
  const files = [...(pick.files ?? [])];
  // 同じ写真を、もう一度選べるようにする
  pick.value = '';
  if (files.length) void add(files);
});

async function add(files: File[]) {
  const room = Math.max(0, PICTURES_MAX - newPhotos().length);
  const from = location.hash;
  const accepted = files.slice(0, room);
  const troubles: string[] = [];
  if (files.length > room) {
    troubles.push(
      `1回に出せるのは${PICTURES_MAX}枚までです。${files.length - room}枚は足していません。`,
    );
  }
  const buttons = [...adders, publishButton];
  for (const button of buttons) button.disabled = true;
  const added: string[] = [];
  for (const [index, file] of accepted.entries()) {
    const doing = `写真を小さくしています（${index + 1}/${accepted.length}）`;
    if (shown.length) say(doing);
    else news(doing);
    try {
      const { date, ...picture } = await shrink(file);
      const draft = newDraft(section, { ...emptyFields, date });
      draft.updatedAt = Date.now();
      const saved = await savePicture({
        ...picture,
        key: draft.key,
        // 続けて足しても、選んだ順に並ぶ
        at: Date.now() + index,
      });
      if (!saveDraft(draft) || !saved) {
        troubles.push(
          `${file.name} をこの端末に保存できません。閉じると消えるので、このまま公開してください。`,
        );
      }
      added.push(draft.key);
    } catch (error) {
      console.error(error);
      troubles.push(
        `${file.name} を開けませんでした。JPEGに変えると、足せることがあります。`,
      );
    }
  }
  for (const button of buttons) button.disabled = false;
  news();
  say('');
  // 縮めている間に、ほかの写真を開いて書いていることもある
  if (added.length && [from, '#new'].includes(location.hash)) {
    location.hash = 'new';
    show(nextPhotos());
    const card = cards.querySelector(`[data-key="${added[0]}"]`);
    card?.scrollIntoView();
  } else if (!shown.length) drawLists();
  if (!troubles.length) return;
  if (shown.length) problem(troubles.join('\n'));
  else news(troubles.join('\n'));
}

/* ---- 公開と、そのほかの操作 ---- */

/** 公開できない所があれば、知らせる */
function findTrouble() {
  for (const { key, fields, base } of shown) {
    const stop = (text: string, name: keyof Fields) => {
      look(false);
      problem(text);
      const input = cards.querySelector<HTMLElement>(
        `[data-key="${key}"] [data-name="${name}"]`,
      )!;
      const details = input.closest('details');
      if (details) details.open = true;
      input.focus();
      return true;
    };
    if (!base && !pictureOf(key)) {
      return stop(
        '画像がこの端末に残っていない写真があります。外して、もう一度足してください。',
        'title',
      );
    }
    if (!fields.title.trim()) return stop('題名がまだありません。', 'title');
    const { length } = fields.body;
    if (length > bodyMax.photo) {
      return stop(
        `ひとことは${bodyMax.photo.toLocaleString()}字までです。いまは${length.toLocaleString()}字あります。`,
        'body',
      );
    }
    const { slug } = fields;
    if (
      !base &&
      slug &&
      (posts?.some(({ id }) => id === slug) ||
        shown.some((other) => other.key !== key && other.fields.slug === slug))
    ) {
      return stop(
        `URLの名前「${slug}」は、ほかの写真と重なっています。`,
        'slug',
      );
    }
  }
}

publishButton.addEventListener('click', () => {
  if (!shown.length || findTrouble()) return;
  const set = shown;
  const [{ fields, base }] = set;
  void send({
    set,
    removes: false,
    ask: async () =>
      base
        ? [await publish(section, fields, base)]
        : publishPhotos(
            set.map(({ key, fields }) => ({
              fields,
              picture: pictureOf(key)!.blob,
            })),
          ),
    isOpen: () => shown === set,
  });
});

onMenu('discard', async () => {
  const set = shown;
  const yes = isNew()
    ? await makeSure(
        `${set.length}枚の写真を捨てますか`,
        'この画面から消えて、元には戻せません。もとの写真は、端末に残ります。',
        '捨てる',
      )
    : await makeSure(
        '直した所を取り消しますか',
        '公開している写真は、そのまま残ります。',
        '取り消す',
      );
  if (!yes) return;
  set.forEach(drop);
  closeDesk();
});
onMenu('remove', async () => {
  const set = shown;
  const [draft] = set;
  if (!draft?.base) return;
  const { base } = draft;
  const yes = await makeSure(
    `「${nameOf(draft)}」を削除しますか`,
    'サイトから消えます。GitHubの履歴には残ります。',
    '削除する',
  );
  if (!yes) return;
  await send({
    set,
    removes: true,
    ask: async () => [await remove(section, base)],
    isOpen: () => shown === set,
  });
});
beforeMenu(() => ({
  changed: shown.some(({ updatedAt }) => updatedAt),
  published: shown.length > 0 && !isNew(),
}));

function drop({ key }: Draft) {
  dropDraft(key);
  forgetPicture(key);
}

/** まとめて出すうちの、1枚だけをやめる */
async function takeOut(key: string) {
  const draft = shown.find((draft) => draft.key === key);
  if (!draft) return;
  const { title, body, alt } = draft.fields;
  const written = [title, body, alt].some((text) => text.trim());
  if (
    written &&
    !(await makeSure(
      `「${nameOf(draft)}」を外しますか`,
      '書いた題名やひとことも消えます。もとの写真は、端末に残ります。',
      '外す',
    ))
  ) {
    return;
  }
  drop(draft);
  const next = nextPhotos();
  if (!next.length) return closeDesk();
  problem();
  show(next);
}

/* ---- 書く所 ---- */

/** カードに画像を出す。公開した写真の画像は、あとから届くことがある */
function drawImages() {
  for (const draft of shown) {
    const picture = imageOf(draft);
    const image = cards.querySelector<HTMLImageElement>(
      `[data-key="${draft.key}"] img`,
    );
    if (!picture || !image?.hidden) continue;
    image.src = picture.large;
    image.width = picture.width;
    image.height = picture.height;
    image.style.setProperty('--ratio', `${picture.width / picture.height}`);
    image.hidden = false;
  }
}

function cardOf({ key, fields, base }: Draft, index: number, count: number) {
  const card = (template.content.cloneNode(true) as DocumentFragment)
    .firstElementChild as HTMLElement;
  card.dataset.key = key;
  card.ariaLabel = count > 1 ? `${index + 1}枚めの写真` : '写真';
  for (const part of card.querySelectorAll<HTMLElement>('[data-new]')) {
    part.hidden = Boolean(base);
  }
  for (const input of card.querySelectorAll<
    HTMLInputElement | HTMLTextAreaElement
  >('[data-name]')) {
    const name = input.dataset.name as 'title' | 'body' | 'date';
    const put = () => {
      // ほかのタブが変えると、下書きは新しいものに替わる
      const draft = shown.find((draft) => draft.key === key);
      if (draft) keep(draft, { [name]: input.value });
    };
    input.value = fields[name];
    // 打っている途中で直すと、ハイフンが打てない
    if (input.dataset.name === 'slug') {
      input.addEventListener('change', () => {
        input.value = toSlug(input.value);
        put();
      });
    } else input.addEventListener('input', put);
  }
  card
    .querySelector('button')!
    .addEventListener('click', () => void takeOut(key));
  return card;
}

/** 書く所に出す。空なら、一覧に戻る */
function show(next: Draft[]) {
  const wasOpen = shown.length > 0;
  shown = next;
  setOpened(next[0]);
  showDesk(next.length > 0);
  if (!next.length) return;
  cards.replaceChildren(
    ...next.map((draft, index) => cardOf(draft, index, next.length)),
  );
  drawImages();
  find('add-more').hidden = !isNew();
  find('caution').hidden = !isNew();
  publishButton.textContent = !isNew()
    ? '変更を公開する'
    : next.length > 1
      ? `${next.length}枚を公開する`
      : '公開する';
  if (!wasOpen) {
    look(false);
    clearPreview();
    cards.parentElement!.scrollTop = 0;
  }
  drawPreview(0);
}

previewFrom(() => (shown.length ? drawPhotos(shown) : undefined));
async function drawPhotos(set: Draft[]) {
  const images = set.map(imageOf);
  const html = await fetchPhotoPreview(
    set.map(({ fields }, index) => ({
      fields,
      width: images[index]?.width ?? 4,
      height: images[index]?.height ?? 3,
    })),
  );
  return html.replaceAll(/data-photo="(\d+)"/g, (_, index) => {
    const image = images[Number(index)];
    return image ? `src="${image.large}"` : '';
  });
}

/* ---- 画面の行き来 ---- */

/** URL の # のあとから、開く写真を決める */
function wanted(): Draft[] {
  if (location.hash === '#new') return nextPhotos();
  const [, type, id] = /^#(draft|post)-([\w-]+)$/.exec(location.hash) ?? [];
  const drafted = [...drafts.values()].find(({ key, base }) =>
    type === 'draft' ? key === id && base : type === 'post' && base?.id === id,
  );
  if (drafted) return drafted.sent ? [] : [drafted];
  const post = type === 'post' && posts?.find((post) => post.id === id);
  if (!post) return [];
  const { fields, version } = post;
  return [newDraft(section, fields, { id: post.id, version })];
}

const nameInUrl = ({ key, base }: Draft) => base?.id ?? key;
const isSame = (a: Draft[], b: Draft[]) =>
  a.map(nameInUrl).join() === b.map(nameInUrl).join();

function route() {
  const next = wanted();
  // 開いている写真を、書いたものごと作り直さない
  if (next.length && isSame(next, shown)) return;
  const wasOpen = shown.length > 0;
  problem();
  say('');
  show(next);
  if (next.length) return;
  drawLists();
  // 書いている間に、別の所で変わったかもしれない
  if (wasOpen) void loadPosts();
}
addEventListener('hashchange', route);

onDraftsChanged(section, async (key) => {
  await loadPictures((key) => drafts.has(key));
  if (!shown.length) {
    drawLists();
    // 別のタブで、公開が終わったかもしれない
    if (!drafts.has(key)) void loadPosts();
    return;
  }
  const next = isNew()
    ? nextPhotos()
    : shown.flatMap((draft) => {
        const now = drafts.get(draft.key);
        if (now) return now.sent ? [] : [now];
        return draft.key === key ? [] : [draft];
      });
  if (!next.length) return closeDesk();
  const touched = [...shown, ...next].some((draft) => draft.key === key);
  if (touched) show(next);
  else shown = next;
});

rememberDevice(true);
// 端末が空きを作るときに、下書きを消さないように頼む
void navigator.storage?.persist?.();
loadDrafts(section);
await loadPictures((key) => drafts.has(key));
route();
void loadPosts().then(() => {
  route();
  drawImages();
  drawPreview(0);
});
void follow();
