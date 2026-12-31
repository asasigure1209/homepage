import { fetchProgress } from './client';
import {
  drafts,
  dropDraft,
  freshDraft,
  giveBack,
  opened,
  saveDraft,
  type Draft,
} from './drafts';
import { closeDesk, freezeDesk } from './frame';
import { drawLists, loadPosts } from './lists';
import { news, problem, reasonOf, refusals, say, signIn } from './notice';
import { nameOf, pictureNames, sectionNames, type Sent } from './post';
import { byAdded, forgetPicture } from './pictures';
import { section } from './section';

// 公開と削除を頼み、終わるまで見届ける

/** 次に、公開の進みを聞く予定 */
let following: ReturnType<typeof setTimeout>;

/** 「題名」。まとめて出したときは、残りの数を添える */
const namesOf = ([first, ...rest]: Draft[]) =>
  `「${nameOf(first)}」${rest.length ? `ほか${rest.length}件` : ''}`;

interface Order {
  /** 1回でまとめて頼むもの。写真のほかは、いつも1つ */
  set: Draft[];
  removes: boolean;
  /** サーバーに頼み、set と同じ順の返事を受け取る */
  ask: () => Promise<Sent[]>;
  /** 書く所に、いまも出しているか */
  isOpen: () => boolean;
}

/** 公開か削除を頼む */
export async function send({ set, removes, ask, isOpen }: Order) {
  // 返事の前に画面が閉じても、送ったことを忘れない
  for (const draft of set) {
    draft.sent = { removes, at: Date.now() };
    saveDraft(draft);
  }
  freezeDesk(true);
  say('送っています');
  problem();
  try {
    const answers = await ask();
    for (const [index, draft] of set.entries()) {
      draft.sent = { removes, at: Date.now(), answer: answers[index] };
      saveDraft(draft);
    }
    if (isOpen()) closeDesk();
    else drawLists();
    clearTimeout(following);
    following = setTimeout(follow, 10_000);
  } catch (error) {
    set.forEach(giveBack);
    const reason = reasonOf(error);
    const text =
      reason === 'unreachable'
        ? `返事が届きませんでした。${removes ? '削除' : '公開'}できていることもあります。少し待ってサイトを見てから、もう一度お試しください。`
        : refusals[reason];
    if (reason === 'changed' || reason === 'no-image') void loadPosts();
    if (isOpen()) {
      freezeDesk(false);
      say('');
      problem(text, error);
    } else {
      drawLists();
      news(`${namesOf(set)}: ${text}`);
    }
  }
}

/** 終わるまで、ときどき聞く。画面を閉じても、次に開いたときに続きから聞く */
export async function follow() {
  clearTimeout(following);
  // まとめて出したものは、コミットが同じ。1回だけ聞く
  const commits = new Set(
    [...drafts.values()].map(({ sent }) => sent?.answer?.commit),
  );
  for (const commit of commits) if (commit) await followOne(commit);
  if (!opened) drawLists();
  if ([...drafts.values()].some(({ sent }) => sent)) {
    following = setTimeout(follow, 10_000);
  }
}

const waitingFor = (commit: string) =>
  [...drafts.values()]
    .filter(({ sent }) => sent?.answer?.commit === commit)
    .sort(byAdded);

async function followOne(commit: string) {
  let progress;
  try {
    progress = await fetchProgress(commit);
  } catch (error) {
    // 返事がないうちは、公開できたともできなかったとも言えない
    const reason = reasonOf(error);
    if (reason === 'signed-out') news(refusals[reason], signIn);
    return;
  }
  // 聞いている間に、ほかのタブが先に受け取っていることがある
  for (const { key } of waitingFor(commit)) freshDraft(key);
  const set = waitingFor(commit);
  if (!set.length) return;
  const name = namesOf(set);
  const { removes, answer } = set[0].sent!;
  if (progress === 'live') {
    for (const { key, fields } of set) {
      dropDraft(key);
      [key, ...pictureNames(fields.body)].forEach(forgetPicture);
    }
    if (removes) news(`${name}を削除しました。`);
    else {
      const page = set.length > 1 ? '' : `${answer!.id}/`;
      news(`${name}を公開しました。`, {
        href: `/${section}/${page}`,
        label: `${sectionNames[section]}を見る`,
      });
    }
    return loadPosts();
  }
  if (progress !== 'failed') return;

  set.forEach(giveBack);
  news(
    `${name}を${removes ? '削除' : '公開'}できませんでした。書いたものは残っています。もう一度試してもだめなら、GitHubに理由が出ています。`,
    {
      href: 'https://github.com/asasigure1209/homepage/actions',
      label: 'GitHubで見る',
    },
  );
}
