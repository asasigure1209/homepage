import { find } from './dom';
import { drafts, opened, type Draft } from './drafts';
import { posts } from './lists';
import { problem, say } from './notice';
import {
  knowsPublished,
  pictureOf,
  publishedPicture,
  savePicture,
  type Picture,
} from './pictures';
import { pictureName, pictureNames, PICTURES_MAX } from './post';
import { shrink } from './shrink';
import { photoAt, putPhoto, type PhotoInText } from './text';
import { current, edit, restoreCaret, toolButton } from './writing';

// 記事の本文に写真を入れる所。本文には、写真の名前と添え書きの入った1行だけを書く

const pick = find<HTMLInputElement>('pick');
const dialog = find<HTMLDialogElement>('photo-dialog');
const image = find<HTMLImageElement>('photo-image');
const caption = find<HTMLInputElement>('photo-caption');
const alt = find<HTMLInputElement>('photo-alt');

const button = toolButton('写真', () => {
  const photo = photoAt(current());
  if (photo) void revise(photo);
  else choose();
});
find('tools').prepend(button);

function choose() {
  problem();
  if (opened && unsentPictures(opened.fields.body).length >= PICTURES_MAX) {
    return problem(
      `一度に出せる新しい写真は${PICTURES_MAX}枚までです。続きは、公開したあとに足せます。`,
    );
  }
  pick.click();
}

pick.addEventListener('change', () => {
  const file = pick.files?.[0];
  // 同じ写真を、もう一度選べるようにする
  pick.value = '';
  if (file) void add(file);
});

const imageOf = (name: string) => publishedPicture(name) ?? pictureOf(name);

/** 本文の写真のうち、まだサイトにないもの */
export const unsentPictures = (body: string): Blob[] =>
  pictureNames(body)
    .filter((name) => !publishedPicture(name))
    .flatMap((name) => pictureOf(name)?.blob ?? []);

/** draft の本文が next に変わると、出せなくなる下書き。サイトから消える写真を、まだ使っている */
export function losers(draft: Draft, next: string): Draft[] {
  const before = posts?.find(({ id }) => id === draft.base?.id)?.fields.body;
  const names = pictureNames(before ?? '').filter(
    (name) =>
      !pictureNames(next).includes(name) &&
      !pictureOf(name) &&
      !posts?.some(
        ({ id, fields }) =>
          id !== draft.base?.id && pictureNames(fields.body).includes(name),
      ),
  );
  return [...drafts.values()].filter(
    ({ key, fields }) =>
      key !== draft.key &&
      pictureNames(fields.body).some((name) => names.includes(name)),
  );
}

type Answer = 'put' | 'below' | 'remove' | '';

/** 添え書きなどを聞く。photo には、書いてもらったものが入る */
async function ask(
  photo: PhotoInText,
  picture: { large: string; width: number; height: number } | undefined,
  isNew: boolean,
): Promise<Answer> {
  image.hidden = !picture;
  if (picture) {
    image.src = picture.large;
    image.width = picture.width;
    image.height = picture.height;
    image.style.setProperty('--ratio', `${picture.width / picture.height}`);
  }
  caption.value = photo.caption;
  alt.value = photo.alt;
  alt.closest('details')!.open = Boolean(photo.alt);
  find('photo-name').textContent = isNew ? '写真を入れる' : '写真を直す';
  find('photo-put').textContent = isNew ? '本文に入れる' : '決める';
  find('photo-caution').hidden = !isNew;
  find('photo-remove').hidden = isNew;
  find('photo-below').hidden = isNew;
  dialog.returnValue = '';
  dialog.showModal();
  dialog.scrollTop = 0;
  await new Promise((resolve) => {
    dialog.addEventListener('close', resolve, { once: true });
    // close は、閉じて本文に書けるようになってから、少し遅れて届く。待つと、その間に書いた文が写真より前に入る
    dialog.querySelector('form')!.onsubmit = (event) => {
      event.preventDefault();
      dialog.close((event.submitter as HTMLButtonElement).value);
      restoreCaret();
      resolve(event);
    };
  });
  photo.caption = caption.value.trim();
  photo.alt = alt.value.trim();
  return dialog.returnValue as Answer;
}

async function add(file: File) {
  const draft = opened;
  if (!draft) return;
  say('写真を小さくしています');
  // 小さくしている間に公開すると、写真が抜けたまま出る
  const buttons = [button, find<HTMLButtonElement>('publish')];
  for (const button of buttons) button.disabled = true;
  let picture: Picture;
  try {
    const { blob, width, height } = await shrink(file);
    const key = await pictureName(
      new Uint8Array(await blob.arrayBuffer()),
      blob.type === 'image/webp' ? 'webp' : 'jpg',
    );
    picture = { key, blob, width, height, at: Date.now() };
  } catch (error) {
    console.error(error);
    return problem(
      `${file.name} を開けませんでした。JPEGに変えると、足せることがあります。`,
    );
  } finally {
    say('');
    for (const button of buttons) button.disabled = false;
  }
  // 縮めている間に、ほかの原稿を開いたり、別のタブで公開したりすることもある
  const isOpen = () => opened?.key === draft.key && !opened.sent;
  if (!isOpen()) return;

  const photo = { name: picture.key, alt: '', caption: '' };
  const url = URL.createObjectURL(picture.blob);
  const answer = await ask(photo, { ...picture, large: url }, true);
  URL.revokeObjectURL(url);
  if (answer !== 'put' || !isOpen()) return;
  // 保存を待つ間に書いた文に、割り込まない
  const saving = savePicture(picture);
  edit((selection) => putPhoto(selection, photo));
  if (!(await saving)) {
    problem(
      '写真をこの端末に保存できません。閉じると消えるので、このまま公開してください。',
    );
  }
}

/** カーソルのある行の写真を直す */
async function revise(photo: PhotoInText) {
  const answer = await ask(photo, imageOf(photo.name), false);
  if (!answer) return;
  edit((selection) =>
    putPhoto(selection, answer === 'remove' ? undefined : photo),
  );
  // いまのカーソルは、写真の下の空いた行にある
  if (answer === 'below') choose();
}

/** 見た目の確認に、写真を入れる。サーバーは画像を持たず、名前だけを __ASTRO_IMAGE_ に書いて返す */
export function fillImages(page: Document) {
  for (const image of page.querySelectorAll('img')) {
    const marked = image.getAttribute('__ASTRO_IMAGE_');
    if (!marked) continue;
    image.removeAttribute('__ASTRO_IMAGE_');
    const { src, alt } = JSON.parse(marked) as { src: string; alt: string };
    const picture = imageOf(src.replace(/^\.\//, ''));
    if (picture) {
      image.src = picture.large;
      image.width = picture.width;
      image.height = picture.height;
      image.alt = alt;
    } else if (knowsPublished) image.replaceWith('（写真が見つかりません）');
  }
}
