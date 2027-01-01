import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  existsSync,
  globSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { after, test } from 'node:test';
import { getFileInfo } from 'prettier';
import { withoutBody } from './article.mjs';

const built = '.vercel/output';
const kept = `${built}-kept`;
const dist = mkdtempSync(join(tmpdir(), 'homepage-'));
const published = join(dist, 'client');
after(() => rmSync(dist, { recursive: true }));

// 記事の本文は、書いた人のもの。書いてあることで公開を止めないように、除いて調べる
const pagesIn = (dir) =>
  globSync('**/*.html', { cwd: dir }).map((file) => ({
    file,
    html: withoutBody(readFileSync(join(dir, file), 'utf8')),
  }));

function brokenLinks(dir) {
  return pagesIn(dir).flatMap(({ file, html }) =>
    [...html.matchAll(/<\w[^>]* href="(\/[^"#?]*)/g)]
      .map(([, href]) => href)
      .filter((href) => {
        const path = join(dir, decodeURI(href));
        return !existsSync(
          href.endsWith('/') ? join(path, 'index.html') : path,
        );
      })
      .map((href) => `${file} → ${href}`),
  );
}

test('書く画面が作ったファイルは、書き方の検査で止めない', async () => {
  // 書く画面は、引用符などを Prettier のとおりには書かない
  for (const folder of globSync('src/content/*')) {
    const { ignored } = await getFileInfo(`${folder}/new.md`, {
      ignorePath: '.prettierignore',
    });
    assert.ok(ignored, `${folder} が .prettierignore にない`);
  }
});

test('公開前の版に、リンク切れがない', () => {
  assert.deepEqual(brokenLinks(`${built}/static`), []);
});

test('公開すると、見本が消えて検索結果に載る', async () => {
  // ビルドは .vercel/output を必ず書き換える。このあとの検査で使うので、よけておく
  rmSync(kept, { recursive: true, force: true }); // 前回、途中で止まったときの残り
  renameSync(built, kept);
  let write;
  try {
    execFileSync('npx', ['astro', 'build', '--outDir', dist], {
      env: { ...process.env, PUBLISHED: 'true' },
      stdio: 'pipe',
    });
    const dir = `${built}/functions/_render.func`;
    const { handler } = JSON.parse(readFileSync(`${dir}/.vc-config.json`));
    const { default: app } = await import(resolve(dir, handler));
    const response = await app.fetch(
      new Request('https://asasigure.com/write/'),
    );
    write = await response.text();
  } finally {
    rmSync(built, { recursive: true, force: true });
    renameSync(kept, built);
  }
  assert.match(write, /<h1[^>]*>書く</);
  assert.ok(write.includes('noindex'), '書く画面が検索結果に載る');
  assert.ok(!write.includes('<form'), '鍵がないのに、ログインを出している');

  const samples = globSync('src/content/**/*.md')
    .map((file) => readFileSync(file, 'utf8'))
    .filter((text) => /^sample: true$/m.test(text))
    .map((text) => /^title: (.+)$/m.exec(text)[1]);

  const pages = pagesIn(published).filter(
    ({ file }) => !file.startsWith('sigureni'),
  );
  assert.ok(pages.some(({ file }) => file === 'index.html'));
  for (const { file, html } of pages) {
    assert.equal(
      html.includes('<meta name="robots" content="noindex">'),
      file === '404.html',
      `${file} の検索よけ`,
    );
    for (const word of [...samples, '>見本が入っています。']) {
      assert.ok(!html.includes(word), `${file} に「${word}」が残っている`);
    }
  }
  assert.deepEqual(brokenLinks(published), []);
  for (const { file, html } of pagesIn(published)) {
    const card =
      /property="og:image" content="https:\/\/asasigure\.com([^"?]+)(?:\?[^"]*)?"/;
    const path = card.exec(html)?.[1];
    assert.ok(
      path && existsSync(join(published, path)),
      `${file} の、共有したときの画像がない`,
    );
  }

  const samplePhotos = globSync('src/content/photo/*.md')
    .filter((file) => /^sample: true$/m.test(readFileSync(file, 'utf8')))
    .map((file) => basename(file, '.md'));
  const leaked = globSync('_astro/*', { cwd: published }).filter((file) =>
    samplePhotos.some((name) => basename(file).startsWith(`${name}.`)),
  );
  assert.deepEqual(leaked, [], '見本の画像が残っている');
});
