import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  afterEnter,
  firstParagraph,
  insertLink,
  photoAt,
  photoLine,
  putPhoto,
  tidy,
  toggleAround,
  toggleCode,
  toggleLines,
} from '../src/write/text.ts';

/** 「|」がカーソル。2つあれば、その間を選んでいる */
const at = (text) => {
  const start = text.indexOf('|');
  const end = text.lastIndexOf('|');
  return {
    value: text.replaceAll('|', ''),
    start,
    end: end > start ? end - 1 : start,
  };
};
const shown = ({ value, start, end }) =>
  start === end
    ? `${value.slice(0, start)}|${value.slice(start)}`
    : `${value.slice(0, start)}|${value.slice(start, end)}|${value.slice(end)}`;

test('日本語のキーボードの記号を直し、コードの中は変えない', () => {
  assert.equal(
    tidy(
      '＃ 見出し\n・ひとつ\n　・ふたつ\n＞引用\n１． 番号\n\n```\n・a\n```\n',
    ),
    '## 見出し\n- ひとつ\n  - ふたつ\n> 引用\n1. 番号\n\n```\n・a\n```',
  );
  // 文の途中の記号と、SVG はそのまま
  const kept =
    '色は・青と＃です\n#タグ\n<svg viewBox="0 0 1 1">\n  <g />\n</svg>';
  assert.equal(tidy(kept), kept);
});

test('説明文は、最初の段落から作る', () => {
  const body =
    '<svg>\n<g/>\n</svg>\n\n---\n\n## 見出し\n\n- a\n\n```\n中\n```\n\n**強い**と[リンク](https://example.com)。\n次の行。\n\nあと';
  assert.equal(firstParagraph(body), '強いとリンク。次の行。');
  assert.equal(firstParagraph('- a\n- b'), '');
  assert.equal([...firstParagraph('𠮷'.repeat(200))].length, 120);
});

test('改行すると箇条書きが続き、空のまま改行すると終わる', () => {
  const enter = (text) => {
    const { value, start } = at(text);
    const next = afterEnter(value, start);
    return next && shown(next);
  };
  assert.equal(enter('・a\n|'), '- a\n- |');
  assert.equal(enter('9. a\n|\nb'), '9. a\n10. |\nb');
  assert.equal(enter('- a\n- \n|'), '- a\n\n|');
  assert.equal(enter('ふつうの文\n|'), undefined);
  assert.equal(enter('```\n・a\n|'), undefined);
});

test('書式のボタンは、付けて、もう一度押すと外れる', () => {
  const twice = (work, text) => {
    const once = work(at(text));
    return [shown(once), shown(work(once))];
  };
  assert.deepEqual(
    twice((s) => toggleLines(s, '- '), '|a\nb|'),
    ['|- a\n- b|', '|a\nb|'],
  );
  assert.deepEqual(
    twice((s) => toggleAround(s, '**', '太字'), 'a|b|c'),
    ['a**|b|**c', 'a|b|c'],
  );
  assert.equal(shown(toggleLines(at('- a|'), '## ')), '## a|');
  assert.equal(shown(toggleAround(at('|'), '**', '太字')), '**|太字|**');
});

test('リンクとコードを入れる', () => {
  assert.equal(shown(insertLink(at('|題|'))), '[題](|https://|)');
  assert.equal(
    shown(insertLink(at('|https://a.jp|'))),
    '[|リンク|](https://a.jp)',
  );
  assert.equal(shown(toggleCode(at('a|b|c'))), 'a`|b|`c');
  assert.equal(
    shown(toggleCode(at('a\n|b\nc|\nd'))),
    'a\n\n```\n|b\nc|\n```\n\nd',
  );
  assert.equal(shown(toggleCode(at('|'))), '```\n|\n```\n\n');
  assert.equal(shown(toggleCode(at('a|'))), 'a\n\n```\n|\n```\n\n');
});

const rain = { name: 'photo-1.webp', alt: '', caption: '' };
const line = '![](./photo-1.webp)';

test('写真は、前後を空けた1行で入る', () => {
  const put = (text, photo = rain) => shown(putPhoto(at(text), photo));
  assert.equal(put('|'), `${line}\n\n|`);
  // 文の途中なら、その行のあと
  assert.equal(put('あ|い\n\u3000う'), `あい\n\n${line}\n\n|\n\n\u3000う`);
  // 続けて入れると、入れた順に並ぶ
  assert.equal(
    put(`あ\n\n${line}\n\n|\n\nう`, { ...rain, name: '2.jpg' }),
    `あ\n\n${line}\n\n![](./2.jpg)\n\n|\n\nう`,
  );
  assert.equal(put('|あ'), `${line}\n\n|\n\nあ`);
  // 写真の行なら、入れ替わる。外すと、行ごと消える
  const text = `あ\n\n![](.|/photo-1.webp)\n\nう`;
  assert.equal(
    put(text, { ...rain, caption: '雨' }),
    `あ\n\n![](./photo-1.webp "雨")\n\n|\n\nう`,
  );
  assert.equal(shown(putPhoto(at(text))), 'あ\n\n|う');
});

test('写真の説明と添え書きは、どんな文字でも元に戻る', () => {
  for (const text of ['雨', 'a "b" [c](d) \\', '&amp; <b> *強* ~~', '\\"']) {
    const photo = { ...rain, alt: text, caption: text };
    assert.deepEqual(photoAt(at(`${photoLine(photo)}|`)), photo);
  }
  for (const text of [
    '|あ',
    '![](https://example.com/a.png)|',
    `あ ${line}|`,
  ]) {
    assert.equal(photoAt(at(text)), undefined);
  }
});

test('説明の ` は、サイトを作るときに文字化けするので除く', () => {
  assert.equal(photoLine({ ...rain, alt: '`x`' }), '![x](./photo-1.webp)');
});

test('写真のすぐ下に続けて書いても、説明文は本文から作る', () => {
  assert.equal(firstParagraph(`${line}\n雨の日。`), '雨の日。');
});
