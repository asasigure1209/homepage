import assert from 'node:assert/strict';
import { test } from 'node:test';
import { processor } from '../src/markdown.ts';
import { photoLine } from '../src/write/text.ts';

const renderer = await processor.createRenderer({ syntaxHighlight: false });
/** 画像の印は、名前だけにする */
const render = async (body) =>
  (await renderer.render(body)).code
    .replace(/__ASTRO_IMAGE_="[^"]*;\.\/([\w.-]+)&[^"]*"/g, '$1')
    .replaceAll(/\n+/g, '')
    .trim();

test('写真だけの行は、添え書きの付いた図になる', async () => {
  assert.equal(
    await render('![](./a.webp "雨の \\"庭\\"")'),
    '<figure><img a.webp><figcaption>雨の "庭"</figcaption></figure>',
  );
  // 空行がなくても、文とは分ける
  assert.equal(
    await render('前\n![](./a.webp)\n**次**\nの行'),
    '<p>前</p><figure><img a.webp></figure><p><strong>次</strong><br>の行</p>',
  );
  assert.equal(await render('文と ![](./a.webp)'), '<p>文と <img a.webp></p>');
});

test('添え書きに書いた記号は、そのまま出る', async () => {
  const caption = '<b> &amp; *強* "x" \\';
  const html = await render(photoLine({ name: 'a.webp', alt: '', caption }));
  assert.ok(
    html.includes('<figcaption>&lt;b> &amp;amp; *強* "x" \\</figcaption>') ||
      html.includes('<figcaption>&lt;b&gt; &amp;amp; *強* "x" \\</figcaption>'),
    html,
  );
});

test('置いてある写真だけに、大きさの候補を付ける', async () => {
  const { code } = await renderer.render(
    '![](./a.webp)\n\n![](https://example.com/b.png)',
  );
  assert.match(code, /widths&quot;:\[480/);
  assert.match(code, /<img src="https:\/\/example.com\/b.png" alt="">/);
});
