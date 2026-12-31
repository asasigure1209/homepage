import { fetchPosts } from './client';
import { find, make } from './dom';
import {
  drafts,
  freshDraft,
  giveBack,
  type Delivery,
  type Draft,
} from './drafts';
import { news, reasonOf, refusals, signIn } from './notice';
import { nameOf, sectionNames, type Fields, type Post } from './post';
import {
  loadPublished,
  pictureOf,
  publishedPicture,
  type Shown,
} from './pictures';
import { section } from './section';
import { firstParagraph } from './text';

// 公開の途中、下書き、公開したものの一覧

/** 公開しているもの。まだ読めていなければ undefined */
export let posts: Post[] | undefined;

const minute = 60_000;

function when(time: number) {
  const date = new Date(time);
  const clock = `${date.getHours()}:${String(date.getMinutes()).padStart(2, '0')}`;
  return date.toDateString() === new Date().toDateString()
    ? `今日 ${clock}`
    : `${date.getMonth() + 1}月${date.getDate()}日 ${clock}`;
}

/** 一覧の2行目。お気に入りは、サイトの一覧と同じ1行目 */
const summary = ({ body }: Fields) =>
  section === 'blog' ? firstParagraph(body) : body.trim().split('\n')[0];

function row(
  href: string | undefined,
  item: { fields: Fields },
  caption: string,
  image?: Shown,
) {
  const line = document.createElement('li');
  const link = make(href ? 'a' : 'div', 'row', '');
  if (href) link.setAttribute('href', href);
  if (image) {
    const picture = document.createElement('img');
    picture.className = 'picture';
    picture.src = image.small;
    picture.alt = '';
    link.append(picture);
  }
  link.append(
    make('p', 'heading', nameOf(item)),
    make('p', 'body sig-soft one-line', summary(item.fields)),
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

const doing = ({ removes, answer }: Delivery) =>
  !answer
    ? '送っています'
    : removes
      ? 'サイトから消しています'
      : '検査しています';

/** 返事を待つ時間（client.ts）より、少し長く */
const answerWithin = section === 'favorites' ? 1.5 : 3.5;
/** 終わったかどうかを、もう待っても分からない */
const isStuck = ({ at, answer }: Delivery) =>
  Date.now() - at > (answer ? 30 : answerWithin) * minute;

const imageOf = ({ key, base }: Draft) =>
  base ? publishedPicture(base.id) : pictureOf(key);

function draftRow(draft: Draft) {
  const about = draft.base
    ? `・公開した${sectionNames[section]}の直しかけ`
    : '';
  return row(
    `#draft-${draft.key}`,
    draft,
    when(draft.updatedAt) + about,
    imageOf(draft),
  );
}

/** 新しい写真はまとめて出すので、1行にする */
function newPhotosRow(set: Draft[]) {
  const [last] = set;
  const names = set.map(({ fields }) => fields.title.trim()).filter(Boolean);
  const fields = {
    ...last.fields,
    title: `まだ出していない写真 ${set.length}枚`,
    body: names.join('、'),
  };
  return row('#new', { fields }, when(last.updatedAt), imageOf(last));
}

function draftRows(unsent: Draft[]) {
  if (section !== 'photo') return unsent.map(draftRow);
  const set = unsent.filter(({ base }) => !base);
  return [
    ...(set.length ? [newPhotosRow(set)] : []),
    ...unsent.filter(({ base }) => base).map(draftRow),
  ];
}

/** 公開か削除を待っている原稿。確かめられないままなら、本人が下書きに戻せる */
function sentRow(draft: Draft) {
  const sent = draft.sent!;
  if (!isStuck(sent)) {
    return row(
      undefined,
      draft,
      `${doing(sent)}（数分かかります）`,
      imageOf(draft),
    );
  }
  const [caption, label] = sent.removes
    ? [
        '削除できたか、確かめられません。一覧に戻すと、いまの状態が分かります。',
        '一覧に戻す',
      ]
    : [
        '公開できたか、確かめられません。下書きに戻してからサイトを見て、出ていれば捨て、出ていなければもう一度公開してください。',
        '下書きに戻す',
      ];
  const line = row(undefined, draft, caption);
  const button = make('button', 'sig-button body', label) as HTMLButtonElement;
  button.type = 'button';
  button.addEventListener('click', () => {
    // ほかのタブで、もう終わっていることがある
    const now = freshDraft(draft.key);
    if (now?.sent) giveBack(now);
    drawLists();
    void loadPosts();
  });
  line.append(button);
  return line;
}

const dateOf = ({ fields }: Post) => fields.date.replaceAll('-', '/');

export function drawLists() {
  const all = [...drafts.values()]
    .filter(({ sent, updatedAt }) => sent || updatedAt)
    .sort((a, b) => b.updatedAt - a.updatedAt);
  fill('sent', all.filter(({ sent }) => sent).map(sentRow));
  fill('drafts', draftRows(all.filter(({ sent }) => !sent)));
  const drafted = new Set(
    all.map(({ base, sent }) => base?.id ?? sent?.answer?.id),
  );
  fill(
    'posts',
    (posts ?? [])
      .filter(({ id }) => !drafted.has(id))
      .map((post) =>
        row(
          `#post-${post.id}`,
          post,
          section === 'photo'
            ? dateOf(post) || '撮影日なし'
            : `${dateOf(post)}・${post.fields.kind}`,
          publishedPicture(post.id),
        ),
      ),
  );
  const state = find('posts-state');
  if (posts) state.textContent = posts.length ? '' : 'まだありません';
  state.hidden = !state.textContent;
}

export async function loadPosts() {
  try {
    [posts] = await Promise.all([
      fetchPosts(section),
      section !== 'favorites' && loadPublished(),
    ]);
  } catch (error) {
    const reason = reasonOf(error);
    find('posts-state').textContent = refusals[reason];
    if (reason === 'signed-out') news(refusals[reason], signIn);
  }
  drawLists();
}
