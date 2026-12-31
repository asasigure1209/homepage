import { RefusedByServer } from './client';
import { find, make } from './dom';
import { BEST_MAX, type Refusal } from './post';
import { section } from './section';

// 書いている人に知らせる文と、出す所

export const refusals: Record<Refusal, string> = {
  'signed-out':
    'ログインが切れました。書いたものは、この端末に残っています。ログインし直すと、続けられます。',
  'not-ready': 'GitHubに保存する鍵が、まだ入っていません。',
  invalid: '公開できない内容が入っています。設定を見直してください。',
  'no-image':
    '本文に、この端末にもサイトにもない写真があります。見た目の確認で「写真が見つかりません」と出る行を消して、もう一度足してください。',
  'bad-picture':
    '写真を受け取れませんでした。その写真を外して、もう一度足してください。',
  taken: 'そのURLの名前は、もう使われています。設定で変えてください。',
  'too-many': `「とくに好きなもの」は${BEST_MAX}つまでです。ほかのどれかを外すか、設定でこれを外すと、公開できます。`,
  changed:
    '開いたあとに、別の所で変わっています。上書きしないように、止めました。原稿をコピーして変更を取り消し、もう一度開いてください。',
  busy: 'ひとつ前の公開が、まだ終わっていません。終わってから、もう一度押してください。',
  unreachable: 'つながりませんでした。少し待って、もう一度お試しください。',
  // 写真の画面には、設定も、原稿のコピーもない
  ...(section === 'photo' && {
    invalid:
      '公開できない内容が入っています。題名、ひとこと、撮影日を見直してください。',
    taken:
      'URLの名前が、ほかの写真と重なっています。「読み上げ用の説明と、URL」を開いて、変えてください。',
    changed:
      '開いたあとに、別の所で変わっています。上書きしないように、止めました。「そのほかの操作」で変更を取り消し、もう一度開いてください。',
  }),
};

export const reasonOf = (error: unknown): Refusal => {
  if (error instanceof RefusedByServer) return error.reason;
  throw error;
};

export const signIn = { href: '/write/', label: 'ログインし直す' };

/** 一覧の上に出す知らせ。text がなければ消す */
export function news(text?: string, link?: { href: string; label: string }) {
  const box = find('news');
  box.hidden = !text;
  if (!text) return;
  box.replaceChildren(make('p', 'body', text));
  if (link) {
    const anchor = make('a', 'body', link.label);
    anchor.setAttribute('href', link.href);
    box.append(anchor);
  }
}

/** 書く所の上に出す、困ったことの知らせ。text がなければ消す */
export function problem(text?: string, error?: unknown) {
  const box = find('problem');
  box.hidden = !text;
  box.querySelector('p')!.textContent = text ?? '';
  box.querySelector('form')!.hidden = !(
    error instanceof RefusedByServer && error.reason === 'signed-out'
  );
}

/** 書く所の一番上に出す、いまの様子 */
export const say = (text: string) => {
  find('state').textContent = text;
};
