import type { Fields } from './post';
import { firstParagraph, tidy } from './text';

export const describe = ({ description, body }: Fields) =>
  description.trim() || firstParagraph(body);

/** GitHub に置く Markdown のファイル。書く画面が扱わない項目は、keep に入れて残す */
export function toFile(
  fields: Fields,
  date: string,
  keep: Record<string, unknown> = {},
): string {
  const front = {
    ...keep,
    title: fields.title.trim(),
    date,
    kind: fields.kind.trim(),
    // 絵やコードだけの記事には、最初の段落がない
    description: describe(fields) || fields.title.trim(),
    art: fields.art,
  };
  // JSON の書き方は、そのまま YAML として読める。date だけは、日付として読ませる
  const lines = Object.entries(front).map(
    ([key, value]) =>
      `${key}: ${key === 'date' ? value : JSON.stringify(value)}`,
  );
  return `---\n${lines.join('\n')}\n---\n\n${tidy(fields.body)}\n`;
}
