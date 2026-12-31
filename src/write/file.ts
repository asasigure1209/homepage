import type { Fields, Section } from './post';
import { firstParagraph, tidy } from './text';

/** 値は JSON の書き方。そのまま YAML として読める。date だけは、日付として読ませる */
const toFrontmatter = (values: Record<string, unknown>) =>
  `---\n${Object.entries(values)
    .map(
      ([key, value]) =>
        `${key}: ${key === 'date' ? value : JSON.stringify(value)}\n`,
    )
    .join('')}---\n`;

export const describe = ({ description, body }: Fields) =>
  description.trim() || firstParagraph(body);

/** GitHub に置く Markdown のファイル。書く画面が扱わない項目は、keep に入れて残す */
export function toFile(
  section: Section,
  fields: Fields,
  date: string,
  keep: Record<string, unknown> = {},
): string {
  const title = fields.title.trim();
  if (section === 'photo') {
    return toFrontmatter({
      ...keep,
      title,
      ...(date && { date }),
      description: fields.body.trim(),
      alt: fields.alt.trim() || title,
    });
  }
  const top = toFrontmatter({
    ...keep,
    title,
    date,
    kind: fields.kind.trim(),
    // 絵やコードだけの記事には、最初の段落がない。
    // お気に入りには本文がなく、好きな理由が説明文になる
    description:
      section === 'blog' ? describe(fields) || title : fields.body.trim(),
    art: fields.art,
    ...(section === 'favorites' && fields.best && { best: true }),
  });
  return section === 'blog' ? `${top}\n${tidy(fields.body)}\n` : top;
}
