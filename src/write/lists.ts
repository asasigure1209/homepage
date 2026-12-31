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
import {
  nameOf,
  sectionNames,
  sections,
  type Fields,
  type Post,
  type Section,
} from './post';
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
const summary = ({
  section,
  fields: { body },
}: Pick<Draft, 'section' | 'fields'>) =>
  section === 'blog' ? firstParagraph(body) : body.trim().split('\n')[0];

function row(
  href: string | undefined,
  item: { section: Section; fields: Fields },
  caption: string,
) {
  const line = document.createElement('li');
  const link = make(href ? 'a' : 'div', 'row', '');
  if (href) link.setAttribute('href', href);
  link.append(
    make('p', 'heading', nameOf(item)),
    make('p', 'body sig-soft one-line', summary(item)),
    make('p', 'caption sig-muted', caption),
  );
  line.append(link);
  return line;
}

function fill(id: string, rows: HTMLElement[]) {
  const list = find(id);
  list.replaceChildren(...rows);
  if (id !== 'blog') list.closest('section')!.hidden = !rows.length;
}

const doing = ({ removes, answer }: Delivery) =>
  !answer
    ? '送っています'
    : removes
      ? 'サイトから消しています'
      : '検査しています';

/** 終わったかどうかを、もう待っても分からない */
const isStuck = ({ at, answer }: Delivery) =>
  Date.now() - at > (answer ? 30 : 1.5) * minute;

/** 公開か削除を待っている原稿。確かめられないままなら、本人が下書きに戻せる */
function sentRow(draft: Draft) {
  const sent = draft.sent!;
  if (!isStuck(sent)) {
    return row(undefined, draft, `${doing(sent)}（数分かかります）`);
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

/** 種類をまたいでも重ならない名前。URL の # のあとにも使う */
const nameIn = (section: Section, id?: string) => `${section}-${id}`;

export function drawLists() {
  const all = [...drafts.values()]
    .filter(({ sent, updatedAt }) => sent || updatedAt)
    .sort((a, b) => b.updatedAt - a.updatedAt);
  fill('sent', all.filter(({ sent }) => sent).map(sentRow));
  fill(
    'drafts',
    all
      .filter(({ sent }) => !sent)
      .map((draft) =>
        row(
          `#draft-${draft.key}`,
          draft,
          `${when(draft.updatedAt)}・${draft.base ? `公開した${sectionNames[draft.section]}の直しかけ` : sectionNames[draft.section]}`,
        ),
      ),
  );
  const drafted = new Set(
    all.map(({ section, base, sent }) =>
      nameIn(section, base?.id ?? sent?.answer?.id),
    ),
  );
  for (const section of sections) {
    fill(
      section,
      (posts ?? [])
        .filter(
          (post) =>
            post.section === section && !drafted.has(nameIn(section, post.id)),
        )
        .map((post) =>
          row(
            `#${nameIn(section, post.id)}`,
            post,
            `${post.fields.date.replaceAll('-', '/')}・${post.fields.kind}`,
          ),
        ),
    );
  }
  const state = find('posts-state');
  if (posts) {
    const written = posts.some(({ section }) => section === 'blog');
    state.textContent = written ? '' : 'まだありません';
  }
  state.hidden = !state.textContent;
}

export async function loadPosts() {
  try {
    posts = await fetchPosts();
  } catch (error) {
    const reason = reasonOf(error);
    find('posts-state').textContent = refusals[reason];
    if (reason === 'signed-out') news(refusals[reason], signIn);
  }
  drawLists();
}
