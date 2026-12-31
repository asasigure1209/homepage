// 検査用の GitHub のうち、リポジトリの読み書き。中身はメモリの中にだけ持つ。
// 本物と違い、CI と Vercel は、進み具合を聞かれるたびに1段ずつ進む。
// 題名に「検査に落ちる」とある記事は、CI で落ちる。
// コミットメッセージに [skip ci] とあると、本物と同じく CI が動かない
import { createHash, createPublicKey, createVerify } from 'node:crypto';
import { readFileSync } from 'node:fs';

const { GITHUB_CLIENT_ID, GITHUB_PRIVATE_KEY } = process.env;
const REPO = '/repos/asasigure1209/homepage';

const hash = (value) =>
  createHash('sha1').update(JSON.stringify(value)).digest('hex');

/** Git と同じ、ファイルの版 */
const versionOf = (content) => {
  const bytes = Buffer.from(content);
  return createHash('sha1')
    .update(`blob ${bytes.length}\0`)
    .update(bytes)
    .digest('hex');
};

const blobs = new Map();
const trees = new Map();
const commits = new Map();
const refs = new Map();

function addTree(files) {
  const sha = hash(files);
  trees.set(sha, files);
  return sha;
}
function addCommit(tree, parents, message, date = new Date()) {
  const sha = hash([tree, parents, message, date]);
  commits.set(sha, { tree, parents, message, date: date.toISOString() });
  return sha;
}

// サイトの中身が増えても減っても、検査が変わらないように、決まった1つずつから始める
const files = {
  'src/content/blog/drawing.md': readFileSync('tests/drawing.md', 'utf8'),
  // 書く画面を使わずに、手で置いた画像
  'src/content/blog/rain.webp': Buffer.from('手で置いた画像'),
  'src/content/favorites/umbrella.md': readFileSync(
    'tests/favorite.md',
    'utf8',
  ),
  'src/content/photo/pond.md': readFileSync('tests/photo.md', 'utf8'),
  'src/content/photo/pond.jpg': Buffer.from('画像'),
  'src/content/photo/lake.webp': Buffer.from('ほかの画像'),
};
refs.set('heads/main', addCommit(addTree(files), [], '初め'));
process.env.VERCEL_GIT_COMMIT_SHA = refs.get('heads/main');

const holds = (head, commit) =>
  head === commit || commits.get(head).parents.some((up) => holds(up, commit));

/** CI と Vercel を、1段だけ進める */
function advance(branch) {
  const sha = refs.get(branch);
  const { tree, parents, message } = commits.get(sha);
  if (message.includes('[skip ci]')) return;
  const main = refs.get('heads/main');
  const text = Object.values(trees.get(tree))
    .filter((content) => typeof content === 'string')
    .join();
  if (parents[0] === main && !text.includes('検査に落ちる')) {
    refs.set('heads/main', sha);
  }
  refs.delete(branch);
}

/** 本物が断る頼み方なら、断る */
function refuses(path, authorization) {
  const token = authorization.replace('Bearer ', '');
  if (path !== `${REPO}/installation` && !path.startsWith('/app/')) {
    return token !== 'installation-token';
  }
  const [head, body, signature] = token.split('.');
  const key = createPublicKey(GITHUB_PRIVATE_KEY.replaceAll('\\n', '\n'));
  const { iss, iat, exp } = JSON.parse(Buffer.from(body, 'base64url'));
  return !(
    createVerify('RSA-SHA256')
      .update(`${head}.${body}`)
      .verify(key, signature, 'base64url') &&
    iss === GITHUB_CLIENT_ID &&
    exp - iat <= 600
  );
}

export function answerForRepository(path, { method, headers, body }) {
  if (!headers['user-agent']) return new Response(null, { status: 403 });
  if (refuses(path, headers.authorization)) {
    return new Response(null, { status: 401 });
  }
  const sent = body && JSON.parse(body);
  const missing = () => new Response(null, { status: 404 });
  const made = (value) => Response.json(value, { status: 201 });

  if (path === `${REPO}/installation`) return Response.json({ id: 7 });
  if (path === '/app/installations/7/access_tokens') {
    const asked = JSON.stringify(sent);
    const least =
      '{"repositories":["homepage"],"permissions":{"contents":"write"}}';
    if (asked !== least) return new Response(null, { status: 422 });
    return made({ token: 'installation-token' });
  }

  if (path === '/graphql') {
    const oid = refs.get('heads/main');
    const inFolder = Object.entries(trees.get(commits.get(oid).tree)).filter(
      ([name]) => name.startsWith(`${sent.variables.folder}/`),
    );
    const entries = inFolder.map(([name, text]) => ({
      name: name.slice(sent.variables.folder.length + 1),
      oid: versionOf(text),
      // 文字でないものは、本物も中身を返さない
      object: { text: typeof text === 'string' ? text : null },
    }));
    const file = entries.length ? { object: { entries } } : null;
    return Response.json({
      data: {
        repository: {
          ref: { target: { oid, tree: { oid: commits.get(oid).tree }, file } },
        },
      },
    });
  }

  const [, kind, rest] = new RegExp(
    `^${REPO}/(git/[a-z-]+|compare)/?(.*)$`,
  ).exec(path);
  if (kind === 'git/blobs') {
    const bytes = Buffer.from(sent.content, sent.encoding);
    blobs.set(versionOf(bytes), bytes);
    return made({ sha: versionOf(bytes) });
  }
  if (kind === 'git/trees') {
    const next = { ...trees.get(sent.base_tree) };
    for (const { path, content, sha } of sent.tree) {
      if (sha === null) {
        // 本物は、ないものを消そうとすると断る
        if (!(path in next)) return new Response(null, { status: 422 });
        delete next[path];
      } else if (sha) next[path] = blobs.get(sha);
      else next[path] = content;
    }
    return made({ sha: addTree(next) });
  }
  if (kind === 'git/commits') {
    if (method === 'POST') {
      return made({ sha: addCommit(sent.tree, sent.parents, sent.message) });
    }
    return Response.json({ committer: { date: commits.get(rest).date } });
  }
  if (kind === 'git/matching-refs') {
    return Response.json(
      [...refs]
        .filter(([name]) => name.startsWith(rest))
        .map(([name, sha]) => ({ ref: `refs/${name}`, object: { sha } })),
    );
  }
  if (kind === 'git/refs' && method === 'POST') {
    refs.set(sent.ref.replace('refs/', ''), sent.sha);
    return made({ ref: sent.ref });
  }
  if (kind === 'git/refs' && method === 'DELETE') {
    refs.delete(rest);
    return new Response(null, { status: 204 });
  }
  if (kind === 'git/ref') {
    if (!refs.has(rest)) {
      // もう main に入っている。次は、公開が終わる
      const [, commit] = /^heads\/post\/(.+)$/.exec(rest);
      if (holds(refs.get('heads/main'), commit)) {
        setTimeout(() => (process.env.VERCEL_GIT_COMMIT_SHA = commit));
      }
      return missing();
    }
    const sha = refs.get(rest);
    setTimeout(() => advance(rest));
    return Response.json({ object: { sha } });
  }
  if (kind === 'compare') {
    const [base, head] = rest
      .split('...')
      .map((name) =>
        refs.has(`heads/${name}`) ? refs.get(`heads/${name}`) : name,
      );
    if (!commits.has(base)) return missing();
    const status =
      base === head ? 'identical' : holds(head, base) ? 'ahead' : 'diverged';
    return Response.json({ status });
  }
  throw new Error(`用意していない頼みごと: ${method} ${path}`);
}
