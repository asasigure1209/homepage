import { fetchProgress, publish, remove } from './client';
import { find } from './dom';
import {
  drafts,
  dropDraft,
  freshDraft,
  giveBack,
  opened,
  saveDraft,
  type Delivery,
  type Draft,
} from './drafts';
import { drawLists, loadPosts } from './lists';
import { news, problem, reasonOf, refusals, say, signIn } from './notice';
import { nameOf, sectionNames } from './post';

// 公開と削除を頼み、終わるまで見届ける

const desk = find('desk');
/** 次に、公開の進みを聞く予定 */
let following: ReturnType<typeof setTimeout>;

/** 公開か削除を頼む */
export async function send(draft: Draft, removes: boolean) {
  const { section, fields, base } = draft;
  // 返事の前に画面が閉じても、送ったことを忘れない
  draft.sent = { removes, at: Date.now() };
  saveDraft(draft);
  // 送ったあとに書き足したものは、公開が終わると消えてしまう
  desk.inert = true;
  say('送っています');
  problem();
  try {
    const answer = removes
      ? await remove(section, base!)
      : await publish(section, fields, base);
    draft.sent = { removes, at: Date.now(), answer };
    saveDraft(draft);
    if (opened === draft) location.hash = '';
    else drawLists();
    clearTimeout(following);
    following = setTimeout(follow, 10_000);
  } catch (error) {
    giveBack(draft);
    const reason = reasonOf(error);
    const text =
      reason === 'unreachable'
        ? `返事が届きませんでした。${removes ? '削除' : '公開'}できていることもあります。少し待ってサイトを見てから、もう一度お試しください。`
        : refusals[reason];
    if (reason === 'changed') void loadPosts();
    if (opened === draft) {
      desk.inert = false;
      say('');
      problem(text, error);
    } else {
      drawLists();
      news(`「${nameOf(draft)}」: ${text}`);
    }
  }
}

/** 終わるまで、ときどき聞く。画面を閉じても、次に開いたときに続きから聞く */
export async function follow() {
  clearTimeout(following);
  for (const draft of [...drafts.values()]) {
    if (draft.sent) await followOne(draft, draft.sent);
  }
  if (!opened) drawLists();
  if ([...drafts.values()].some(({ sent }) => sent)) {
    following = setTimeout(follow, 10_000);
  }
}

async function followOne({ key }: Draft, sent: Delivery) {
  if (!sent.answer) return;
  const { id, commit } = sent.answer;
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
  const draft = freshDraft(key);
  if (draft?.sent?.answer?.commit !== commit) return;
  const name = `「${nameOf(draft)}」`;
  if (progress === 'live') {
    dropDraft(key);
    if (sent.removes) news(`${name}を削除しました。`);
    else {
      news(`${name}を公開しました。`, {
        href: `/${draft.section}/${id}/`,
        label: `${sectionNames[draft.section]}を見る`,
      });
    }
    return loadPosts();
  }
  if (progress !== 'failed') return;

  giveBack(draft);
  news(
    `${name}を${sent.removes ? '削除' : '公開'}できませんでした。書いたものは残っています。もう一度試してもだめなら、GitHubに理由が出ています。`,
    {
      href: 'https://github.com/asasigure1209/homepage/actions',
      label: 'GitHubで見る',
    },
  );
}
