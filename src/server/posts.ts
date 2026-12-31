import { parseFrontmatter } from '@astrojs/internal-helpers/frontmatter';
import { artNames } from '../art/shapes';
import { toFile } from '../write/file';
import {
  emptyFields,
  today,
  type Fields,
  type Post,
  type Refusal,
  type Sent,
  type Version,
} from '../write/post';
import { firstParagraph } from '../write/text';
import { render } from './render';
import { isBusy, readFolder, submit, type Snapshot } from './repository';

const FOLDER = 'src/content/blog';

/** 頼まれたことを、分かっている理由で断る */
export class Refused extends Error {
  constructor(readonly reason: Refusal) {
    super(reason);
  }
}

function fromFile(id: string, text: string) {
  const { frontmatter, content } = parseFrontmatter(text);
  const { title, date, kind, description, art, ...keep } = frontmatter;
  const body = content.trim();
  const fields: Fields = {
    title: String(title ?? ''),
    body,
    kind: String(kind ?? ''),
    // 本文から作ったままの説明文は、本文を直したときに付いてくるようにする
    description:
      description === firstParagraph(body) || description === title
        ? ''
        : String(description ?? ''),
    art: artNames.includes(art) ? art : emptyFields.art,
    date: day(date),
    slug: id,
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

export async function listPosts(): Promise<Post[]> {
  const { files } = await readFolder(FOLDER);
  return files
    .map(({ name, version, text }) => ({
      id: idOf(name),
      version,
      fields: fromFile(idOf(name), text).fields,
    }))
    .sort((a, b) => b.fields.date.localeCompare(a.fields.date));
}

/** 空いている URL の名前。書いた人が決めたものは、勝手に変えない */
function newId({ files }: Snapshot, { slug }: Fields, date: string) {
  const taken = new Set(files.map(({ name }) => idOf(name)));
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

/** 記事を出す。base があれば、その記事を直す */
export async function publish(fields: Fields, base?: Version): Promise<Sent> {
  // 画像のファイルは、まだ送れない。このまま出すと、サイトを作るときに止まる
  const { localImages } = await render(fields.body);
  if (localImages.length) throw new Refused('no-image');
  const now = await readFolder(FOLDER);
  return base ? revise(now, fields, base) : add(now, fields);
}

function add(now: Snapshot, fields: Fields) {
  const date = fields.date || today();
  const text = toFile(fields, date);
  const same = now.files.find((file) => file.text === text);
  if (same) return { id: idOf(same.name), commit: now.commit };
  const id = newId(now, fields, date);
  return send(now, id, text, `記事 ${id} を出す`);
}

function revise(now: Snapshot, fields: Fields, { id, version }: Version) {
  const file = fileOf(now, id);
  if (!file) throw new Refused('changed');
  const before = fromFile(id, file.text);
  const text = toFile(fields, before.fields.date, before.keep);
  if (file.text === text) return { id, commit: now.commit };
  // 開いたあとに、別の所で変わっている。上書きしない
  if (file.version !== version) throw new Refused('changed');
  return send(now, id, text, `記事 ${id} を直す`);
}

export async function remove({ id, version }: Version): Promise<Sent> {
  const now = await readFolder(FOLDER);
  const file = fileOf(now, id);
  if (!file) return { id, commit: now.commit };
  if (file.version !== version) throw new Refused('changed');
  return send(now, id, undefined, `記事 ${id} を消す`);
}

// message に題名を入れない。[skip ci] や @名前 があると、GitHub が反応してしまう
async function send(
  now: Snapshot,
  id: string,
  text: string | undefined,
  message: string,
): Promise<Sent> {
  if (await isBusy()) throw new Refused('busy');
  const path = `${FOLDER}/${id}.md`;
  return { id, commit: await submit(now, path, text, message) };
}
