import { find, make } from './dom';
import { opened } from './drafts';
import { describe } from './file';
import { posts } from './lists';
import { BEST_MAX, sectionNames, today, type Section } from './post';
import { change } from './writing';
import { artNames, type ArtName } from '../art/shapes';

// 記事とお気に入りの設定の窓

const dialog = find<HTMLDialogElement>('settings-dialog');

const inputs = {
  kind: find<HTMLInputElement>('kind'),
  description: find<HTMLTextAreaElement>('description'),
  date: find<HTMLInputElement>('date'),
  slug: find<HTMLInputElement>('slug'),
};
const best = find<HTMLInputElement>('best');
const arts = [
  ...find('arts').querySelectorAll<HTMLInputElement>('input[name="art"]'),
];

/** はじめから出しておく分類 */
const firstKinds: Record<Section, string[]> = {
  blog: ['暮らし', '散歩', 'デザイン', '開発'],
  favorites: ['ゲーム', '本', '道具'],
};

function drawKinds(section: Section) {
  const used = (posts ?? [])
    .filter((post) => post.section === section)
    .map(({ fields }) => fields.kind);
  const names = new Set([...used, ...firstKinds[section]]);
  find('kinds').replaceChildren(
    ...[...names].filter(Boolean).map((name) => {
      const button = make('button', 'body', name) as HTMLButtonElement;
      button.type = 'button';
      button.ariaPressed = String(name === inputs.kind.value.trim());
      button.addEventListener('click', () => {
        inputs.kind.value = name;
        change({ kind: name });
        drawKinds(section);
      });
      return button;
    }),
  );
}

const artsFor: Record<Section, readonly ArtName[]> = {
  // トップに大きく出しても合うものだけ
  blog: ['after-rain', 'puddle'],
  // しぐれ煮の絵は、その記事のためのもの
  favorites: artNames.filter((name) => name !== 'sigureni'),
};

/** 選べる絵と、いま付いている絵だけを出す */
function drawArts(section: Section, art: ArtName) {
  for (const input of arts) {
    const name = input.value as ArtName;
    input.checked = name === art;
    input.closest('label')!.hidden =
      name !== art && !artsFor[section].includes(name);
  }
}

/** もう4つあるときは、選べないようにする。最後に決めるのはサーバー */
function drawBest(id: string | undefined, checked: boolean) {
  const others = (posts ?? []).filter(
    ({ section, id: other, fields }) =>
      section === 'favorites' && other !== id && fields.best,
  );
  best.checked = checked;
  best.disabled = !checked && others.length >= BEST_MAX;
  find('best-note').textContent = best.disabled
    ? `もう${BEST_MAX}つあります。どれかを外して公開すると、選べます。`
    : `お気に入りのページの上に出ます。${BEST_MAX}つまでです。`;
}

export function openSettings() {
  if (!opened) return;
  const { section, fields, base } = opened;
  find('settings-name').textContent = `${sectionNames[section]}の設定`;
  for (const [name, input] of Object.entries(inputs)) {
    input.value = fields[name as keyof typeof inputs];
  }
  inputs.description.placeholder = describe({ ...fields, description: '' });
  inputs.date.max = today();
  for (const field of dialog.querySelectorAll<HTMLElement>(
    '[data-new], [data-only]',
  )) {
    const { only = section } = field.dataset;
    field.hidden =
      only !== section || ('new' in field.dataset && Boolean(base));
  }
  drawKinds(section);
  drawArts(section, fields.art);
  drawBest(base?.id, fields.best);
  dialog.showModal();
}
find('settings').addEventListener('click', openSettings);
for (const [name, input] of Object.entries(inputs)) {
  input.addEventListener('input', () => {
    if (name !== 'slug') change({ [name]: input.value });
    if (name === 'kind' && opened) drawKinds(opened.section);
  });
}
for (const input of arts) {
  input.addEventListener('change', () =>
    change({ art: input.value as ArtName }),
  );
}
best.addEventListener('change', () => change({ best: best.checked }));
// 打っている途中で直すと、ハイフンが打てない
inputs.slug.addEventListener('change', () => {
  inputs.slug.value = inputs.slug.value
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  change({ slug: inputs.slug.value });
});

export const closeSettings = () => dialog.close();
