import { find } from './dom';
import { problem, reasonOf, refusals } from './notice';

// 見た目の確認。パソコンでは書いている横に、スマホでは切り替えて出す

const desk = find('desk');
const preview = find<HTMLIFrameElement>('preview');

const wide = matchMedia('(min-width: 900px)');
const isLooking = () => wide.matches || 'looking' in desk.dataset;
let asked = 0;
let previewFailed = false;
let later: ReturnType<typeof setTimeout>;

/** 開いているものの、公開したときの見た目を頼む。開いていなければ undefined */
let source: () => Promise<string> | undefined = () => undefined;
/** 届いた見た目に、端末の中にある画像を入れる */
let dress: (page: Document) => void = () => {};
export const previewFrom = (ask: typeof source, fill = dress) => {
  source = ask;
  dress = fill;
};

export function drawPreview(delay = 600) {
  if (!isLooking()) return;
  clearTimeout(later);
  later = setTimeout(async () => {
    const order = ++asked;
    let html;
    try {
      html = await source();
    } catch (error) {
      if (order !== asked) return;
      problem(refusals[reasonOf(error)], error);
      previewFailed = true;
      return;
    }
    // 待っている間に、一覧に戻っていることがある。先に頼んだものが、あとから届くこともある
    if (!html || order !== asked) return;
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
  dress(next);
  if (shown) {
    // 同じ画像は、読み直すとちらつくので、いまのものを使う
    for (const image of next.querySelectorAll('img[src]')) {
      const same = [...shown.querySelectorAll('img')].find(
        (old) => old.getAttribute('src') === image.getAttribute('src'),
      );
      if (!same) continue;
      same.alt = (image as HTMLImageElement).alt;
      image.replaceWith(same);
    }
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

export function look(on: boolean) {
  desk.toggleAttribute('data-looking', on);
  if (on) drawPreview(0);
}
find('look').addEventListener('click', () => look(true));
find('write').addEventListener('click', () => look(false));
wide.addEventListener('change', () => drawPreview(0));

/** 前に開いた原稿を、見せない */
export function clearPreview() {
  preview.contentDocument?.querySelector('main')?.replaceChildren();
}
