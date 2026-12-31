// 原稿の文字を扱う関数。画面にもサーバーにも触らない

// \u3000 は、全角の空白

/** 日本語のキーボードで打ちやすい記号を、行の頭でだけ Markdown の記号に直す */
export const tidyLine = (line: string) =>
  line
    .replace(
      /^([ \u3000]*)・[ \u3000]*/,
      (_, indent: string) => `${indent.replaceAll('\u3000', '  ')}- `,
    )
    .replace(
      /^([#＃]{1,4})[ \u3000]+/,
      (_, marks: string) => `${'#'.repeat(Math.max(2, marks.length))} `,
    )
    .replace(/^＞[ \u3000]*/, '> ')
    .replace(
      /^([0-9０-９]{1,3})[.．][ \u3000]+/,
      (_, number: string) => `${number.normalize('NFKC')}. `,
    );

const fence = /^\s*(```|~~~)/;

/** 原稿の全体を直す。コードの中は変えない */
export function tidy(text: string): string {
  let code = false;
  return text
    .split('\n')
    .map((line) => {
      if (fence.test(line)) code = !code;
      return code || fence.test(line) ? line : tidyLine(line);
    })
    .join('\n')
    .trim();
}

/** 一覧や、共有したときに出る説明文。本文の最初の段落から作る */
export function firstParagraph(body: string): string {
  let code = false;
  const blocks: string[][] = [[]];
  for (const line of tidy(body).split('\n')) {
    if (fence.test(line)) code = !code;
    else if (code) continue;
    else if (line.trim()) blocks.at(-1)!.push(line.trim());
    else blocks.push([]);
  }
  const text = blocks
    // 見出し、箇条書き、引用、写真、HTML は、説明文にしない
    .find(
      ([first]) =>
        first && !/^(#{1,6} |[-*+] |[-*_]{3,}$|\d+\. |[>|<]|!\[)/.test(first),
    )
    ?.join('')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\*\*|~~|`/g, '')
    .trim();
  if (!text) return '';
  const letters = [...text];
  return letters.length > 120 ? `${letters.slice(0, 119).join('')}…` : text;
}

/** 本文の欄。s から e までを選んでいる */
export interface Selection {
  value: string;
  start: number;
  end: number;
}

const list = /^(\s*)([-*+]|\d+\.|>)( +)/;

/** 改行した直後に呼ぶ。箇条書きの続きを作る。空の箇条書きなら、そこで終わらせる */
export function afterEnter(value: string, at: number): Selection | undefined {
  const end = at - 1;
  const start = value.lastIndexOf('\n', end - 1) + 1;
  const fences = value.slice(0, start).match(/^\s*(```|~~~)/gm) ?? [];
  if (fences.length % 2) return;

  const typed = value.slice(start, end);
  const line = tidyLine(typed);
  const mark = list.exec(line);
  const at_ = (value: string, caret: number) => ({
    value,
    start: caret,
    end: caret,
  });
  if (mark && !line.slice(mark[0].length).trim()) {
    // 空行を残さないと、次の文が箇条書きの続きになる
    return at_(`${value.slice(0, start)}\n${value.slice(at)}`, start + 1);
  }
  if (!mark && line === typed) return;
  const next = mark
    ? `${mark[1]}${/\d/.test(mark[2]) ? `${parseInt(mark[2]) + 1}.` : mark[2]} `
    : '';
  return at_(
    `${value.slice(0, start)}${line}\n${next}${value.slice(at)}`,
    start + line.length + 1 + next.length,
  );
}

/** 選んだ行の頭に印を付ける。全部に付いていれば外す */
export function toggleLines(
  { value, start, end }: Selection,
  mark: string,
): Selection {
  const from = value.lastIndexOf('\n', start - 1) + 1;
  const next = value.indexOf('\n', end);
  const to = next < 0 ? value.length : next;
  const lines = value.slice(from, to).split('\n').map(tidyLine);
  const all = lines.every((line) => line.startsWith(mark));
  const text = lines
    .map((line) => {
      if (all) return line.slice(mark.length);
      if (line.startsWith(mark)) return line;
      return mark + line.replace(/^(#{1,6} |[-*+] |\d+\. |> )/, '');
    })
    .join('\n');
  return {
    value: value.slice(0, from) + text + value.slice(to),
    start: start === end ? from + text.length : from,
    end: from + text.length,
  };
}

/** 選んだ文字を印ではさむ。はさんであれば外す */
export function toggleAround(
  { value, start, end }: Selection,
  mark: string,
  sample: string,
): Selection {
  const size = mark.length;
  const text = value.slice(start, end);
  if (
    text &&
    value.slice(start - size, start) === mark &&
    value.slice(end, end + size) === mark
  ) {
    return {
      value: value.slice(0, start - size) + text + value.slice(end + size),
      start: start - size,
      end: end - size,
    };
  }
  const inner = text || sample;
  return {
    value: value.slice(0, start) + mark + inner + mark + value.slice(end),
    start: start + size,
    end: start + size + inner.length,
  };
}

/** リンクにする。URL を選んでいれば、文字のほうを書いてもらう */
export function insertLink({ value, start, end }: Selection): Selection {
  const text = value.slice(start, end);
  const isUrl = /^https?:\/\/\S+$/.test(text);
  const label = isUrl || !text ? 'リンク' : text;
  const url = isUrl ? text : 'https://';
  const labelAt = start + 1;
  const urlAt = labelAt + label.length + 2;
  const pickUrl = Boolean(text) && !isUrl;
  return {
    value: `${value.slice(0, start)}[${label}](${url})${value.slice(end)}`,
    start: pickUrl ? urlAt : labelAt,
    end: pickUrl ? urlAt + url.length : labelAt + label.length,
  };
}

/** コードにする。1行の途中なら短い印、それ以外は囲みにする */
export function toggleCode(selection: Selection): Selection {
  const { value, start, end } = selection;
  const text = value.slice(start, end);
  if (text && !text.includes('\n')) return toggleAround(selection, '`', '');
  const before = value.slice(0, start);
  const after = value.slice(end);
  const gap = !before || before.endsWith('\n\n') ? '' : '\n\n';
  const lead = `${before.replace(/\n$/, gap ? '' : '\n')}${gap}\`\`\`\n`;
  return {
    value: `${lead}${text}\n\`\`\`\n${after.startsWith('\n') ? '' : '\n'}${after}`,
    start: lead.length,
    end: lead.length + text.length,
  };
}

/** URL に使える形にする */
export const toSlug = (text: string) =>
  text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
