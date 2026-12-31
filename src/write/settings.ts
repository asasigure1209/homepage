import { find, make } from './dom';
import { opened } from './drafts';
import { describe } from './file';
import { posts } from './lists';
import { today } from './post';
import { change } from './writing';

// 記事の設定の窓

const dialog = find<HTMLDialogElement>('settings-dialog');

const inputs = {
  kind: find<HTMLInputElement>('kind'),
  description: find<HTMLTextAreaElement>('description'),
  art: find<HTMLSelectElement>('art'),
  date: find<HTMLInputElement>('date'),
  slug: find<HTMLInputElement>('slug'),
};

function drawKinds() {
  const used = (posts ?? []).map(({ fields }) => fields.kind);
  const names = new Set([...used, '暮らし', '散歩', 'デザイン', '開発']);
  find('kinds').replaceChildren(
    ...[...names].filter(Boolean).map((name) => {
      const button = make('button', 'body', name) as HTMLButtonElement;
      button.type = 'button';
      button.ariaPressed = String(name === inputs.kind.value.trim());
      button.addEventListener('click', () => {
        inputs.kind.value = name;
        change({ kind: name });
        drawKinds();
      });
      return button;
    }),
  );
}

export function openSettings() {
  if (!opened) return;
  const { fields, base } = opened;
  for (const [name, input] of Object.entries(inputs)) {
    input.value = fields[name as keyof typeof inputs];
  }
  inputs.description.placeholder = describe({ ...fields, description: '' });
  inputs.date.max = today();
  for (const field of dialog.querySelectorAll<HTMLElement>('[data-new]')) {
    field.hidden = Boolean(base);
  }
  drawKinds();
  dialog.showModal();
}
find('settings').addEventListener('click', openSettings);
for (const [name, input] of Object.entries(inputs)) {
  input.addEventListener('input', () => {
    if (name !== 'slug') change({ [name]: input.value });
    if (name === 'kind') drawKinds();
  });
}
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
