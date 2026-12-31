import { parseFrontmatter } from '@astrojs/internal-helpers/frontmatter';
import { artNames } from '../art/shapes';
import { toFile } from '../write/file';
import {
  BEST_MAX,
  emptyFields,
  isPictureName,
  pictureName,
  sectionNames,
  today,
  type Fields,
  type Post,
  type Refusal,
  type Section,
  type Sent,
  type Version,
} from '../write/post';
import { firstParagraph } from '../write/text';
import { render } from './render';
import type { Picture } from './picture';
import {
  isBusy,
  readFolder,
  submit,
  versionOf,
  type Change,
  type Snapshot,
} from './repository';

const folderOf = (section: Section) => `src/content/${section}`;

/** 頼まれたことを、分かっている理由で断る */
export class Refused extends Error {
  constructor(readonly reason: Refusal) {
    super(reason);
  }
}

function fromFile(section: Section, id: string, text: string) {
  const { frontmatter, content } = parseFrontmatter(text);
  if (section === 'photo') {
    const { title, date, description, alt, ...keep } = frontmatter;
    const fields: Fields = {
      ...emptyFields,
      title: String(title ?? ''),
      body: String(description ?? '').trim(),
      // 題名を使っただけの説明は、題名を直したときに付いてくるようにする
      alt: alt === title ? '' : String(alt ?? ''),
      date: day(date),
      slug: id,
    };
    return { fields, keep };
  }
  const { title, date, kind, description, art, ...keep } = frontmatter;
  const common = {
    title: String(title ?? ''),
    kind: String(kind ?? ''),
    art: artNames.includes(art) ? art : emptyFields.art,
    date: day(date),
    slug: id,
  };
  if (section === 'favorites') {
    const { best, ...rest } = keep;
    const body = String(description ?? '').trim();
    const fields = { ...emptyFields, ...common, body, best: best === true };
    return { fields, keep: rest };
  }
  const body = content.trim();
  const fields: Fields = {
    ...emptyFields,
    ...common,
    body,
    // 本文から作ったままの説明文は、本文を直したときに付いてくるようにする
    description:
      description === firstParagraph(body) || description === title
        ? ''
        : String(description ?? ''),
  };
  return { fields, keep };
}

const day = (date: unknown) =>
  date instanceof Date
    ? date.toISOString().slice(0, 10)
    : String(date ?? '').slice(0, 10);

const idOf = (name: string) => name.replace(/\.md$/, '');
const fileOf = ({ files }: Snapshot, id: string) =>
  files.find(({ name }) => name === `${id}.md`);

export async function listPosts(section: Section): Promise<Post[]> {
  const { files } = await readFolder(folderOf(section));
  return files
    .map(({ name, version, text }) => ({
      id: idOf(name),
      version,
      fields: fromFile(section, idOf(name), text).fields,
    }))
    .sort((a, b) => b.fields.date.localeCompare(a.fields.date));
}

/** 空いている URL の名前。書いた人が決めたものは、勝手に変えない */
function newId(
  { files, others }: Snapshot,
  { slug }: Fields,
  date: string,
  /** 一緒に出すほかのものが、もう使う名前 */
  used: string[] = [],
) {
  const taken = new Set([
    ...files.map(({ name }) => idOf(name)),
    // 画像も、同じ名前で置く。ほかの写真のものを上書きしない
    ...[...others.keys()].map((name) => name.replace(/\.\w+$/, '')),
    ...used,
  ]);
  if (slug) {
    if (taken.has(slug)) throw new Refused('taken');
    return slug;
  }
  let id = date;
  for (let count = 2; taken.has(id); count++) id = `${date}-${count}`;
  return id;
}

/*
 * 頼んだ側に返事が届かず、同じことをもう一度頼まれることがある。
 * すでにそのとおりなら、新しいコミットは作らず、いまの main を返す
 */

/**
 * 記事かお気に入りを出す。base があれば、それを直す。写真は、直すときだけ使う。
 * pictures は、記事の本文に新しく入れた写真
 */
export async function publish(
  section: Section,
  fields: Fields,
  base?: Version,
  pictures: Picture[] = [],
): Promise<Sent> {
  const now = await readFolder(folderOf(section));
  const images =
    section === 'blog' ? await newImages(now, fields.body, pictures) : [];
  if (base) return revise(section, now, fields, base, images);
  if (section === 'photo') throw new Refused('invalid');
  return add(section, now, fields, images);
}

/** 本文の写真のうち、まだ置いていないもの。1つでも足りないと、サイトを作るときに止まるので断る */
async function newImages(
  { others }: Snapshot,
  body: string,
  pictures: Picture[],
): Promise<Change[]> {
  const sent = new Map<string, Uint8Array>();
  for (const { bytes, extension } of pictures) {
    sent.set(`./${await pictureName(bytes, extension)}`, bytes);
  }
  const { localImages } = await render(body);
  return localImages.flatMap((path) => {
    const name = path.replace(/^\.\//, '');
    if (others.has(name)) return [];
    const content = sent.get(path);
    if (!content) throw new Refused('no-image');
    return [{ path: `${folderOf('blog')}/${name}`, content }];
  });
}

/** id の中身が text に変わると、どこからも使われなくなる画像を消す。記事に手で置いたものは残す */
function dropImages(
  section: Section,
  { files, others }: Snapshot,
  id: string,
  text = '',
): Change[] {
  const before = files.find(({ name }) => name === `${id}.md`)?.text ?? '';
  const after = [
    text,
    ...files.filter(({ name }) => name !== `${id}.md`).map(({ text }) => text),
  ];
  return [...others.keys()]
    .filter(
      (name) =>
        (section === 'photo' || isPictureName(name)) &&
        before.includes(`./${name}`) &&
        !after.some((text) => text.includes(`./${name}`)),
    )
    .map((name) => ({ path: `${folderOf(section)}/${name}` }));
}

function add(
  section: Section,
  now: Snapshot,
  fields: Fields,
  images: Change[],
) {
  const date = fields.date || today();
  const text = toFile(section, fields, date);
  const same = now.files.find((file) => file.text === text);
  if (same) return { id: idOf(same.name), commit: now.commit };
  const id = newId(now, fields, date);
  if (fields.best) checkBest(section, now, id);
  return send(section, now, id, text, '出す', images);
}

/** 写真を、1回でまとめて出す */
export async function addPhotos(
  photos: { fields: Fields; picture: Picture }[],
): Promise<Sent[]> {
  const now = await readFolder(folderOf('photo'));
  const changes: Change[] = [];
  const ids: string[] = [];
  for (const { fields, picture } of photos) {
    const textFor = (image: string) =>
      toFile('photo', fields, fields.date, { image: `./${image}` });
    const version = versionOf(picture.bytes);
    const same = now.files.find(({ name, text }) => {
      const image = `${idOf(name)}.${picture.extension}`;
      return now.others.get(image) === version && text === textFor(image);
    });
    const id = same ? idOf(same.name) : newId(now, fields, today(), ids);
    ids.push(id);
    if (same) continue;
    const image = `${id}.${picture.extension}`;
    changes.push(
      { path: `${folderOf('photo')}/${image}`, content: picture.bytes },
      { path: `${folderOf('photo')}/${id}.md`, content: textFor(image) },
    );
  }
  const commit = changes.length
    ? await submitWhenFree(now, changes, `写真 ${ids.join('、')} を出す`)
    : now.commit;
  return ids.map((id) => ({ id, commit }));
}

function revise(
  section: Section,
  now: Snapshot,
  fields: Fields,
  { id, version }: Version,
  images: Change[],
) {
  const file = fileOf(now, id);
  if (!file) throw new Refused('changed');
  const before = fromFile(section, id, file.text);
  // 撮影日は、あとから分かることがある
  const date = section === 'photo' ? fields.date : before.fields.date;
  const text = toFile(section, fields, date, before.keep);
  if (file.text === text) return { id, commit: now.commit };
  // 開いたあとに、別の所で変わっている。上書きしない
  if (file.version !== version) throw new Refused('changed');
  if (fields.best && !before.fields.best) checkBest(section, now, id);
  return send(section, now, id, text, '直す', [
    ...images,
    ...dropImages(section, now, id, text),
  ]);
}

/** 「とくに好きなもの」に、id を足せるか */
function checkBest(section: Section, { files }: Snapshot, id: string) {
  const others = files.filter(
    ({ name, text }) =>
      idOf(name) !== id && fromFile(section, idOf(name), text).fields.best,
  );
  if (others.length >= BEST_MAX) throw new Refused('too-many');
}

export async function remove(
  section: Section,
  { id, version }: Version,
): Promise<Sent> {
  const now = await readFolder(folderOf(section));
  const file = fileOf(now, id);
  if (!file) return { id, commit: now.commit };
  if (file.version !== version) throw new Refused('changed');
  const images = dropImages(section, now, id);
  return send(section, now, id, undefined, '消す', images);
}

// メッセージに題名を入れない。[skip ci] や @名前 があると、GitHub が反応してしまう
async function send(
  section: Section,
  now: Snapshot,
  id: string,
  text: string | undefined,
  work: '出す' | '直す' | '消す',
  images: Change[],
): Promise<Sent> {
  const path = `${folderOf(section)}/${id}.md`;
  const message = `${sectionNames[section]} ${id} を${work}`;
  const changes = [{ path, content: text }, ...images];
  return { id, commit: await submitWhenFree(now, changes, message) };
}

async function submitWhenFree(
  now: Snapshot,
  changes: Change[],
  message: string,
) {
  if (await isBusy()) throw new Refused('busy');
  return submit(now, changes, message);
}
