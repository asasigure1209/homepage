import { find } from './dom';

// 書く所の枠の動き。記事、お気に入り、写真のどれでも使う

const desk = find('desk');
const page = document.querySelector<HTMLElement>('.page')!;

/** 書く所と一覧を切り替える */
export function showDesk(on: boolean) {
  desk.inert = false;
  desk.hidden = !on;
  page.hidden = on;
}

/** 送っている間は、書き足せなくする。書き足したものは、公開が終わると消えてしまう */
export const freezeDesk = (on: boolean) => {
  desk.inert = on;
};

/** 開いている原稿を閉じて、一覧に戻る */
export const closeDesk = () => {
  location.hash = '';
};
find('back').addEventListener('click', closeDesk);

const sure = find<HTMLDialogElement>('sure');
/** 元に戻せない操作の前に、1回だけ確かめる */
export function makeSure(name: string, note: string, yes: string) {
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
/** 「…」の中の操作 */
export const onMenu = (id: string, work: () => unknown) =>
  find(id).addEventListener('click', () => {
    more.hidePopover();
    void work();
  });

/** 「…」を開く前に、いま使えるものだけにする */
export const beforeMenu = (
  state: () => { changed: boolean; published: boolean },
) =>
  more.addEventListener('beforetoggle', () => {
    const { changed, published } = state();
    const discard = find('discard');
    discard.textContent = published ? '変更を取り消す' : '下書きを捨てる';
    discard.hidden = !changed;
    find('remove').hidden = !published;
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
