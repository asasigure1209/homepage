import { createHash, createPrivateKey, createSign } from 'node:crypto';
import { GITHUB_CLIENT_ID, GITHUB_PRIVATE_KEY } from 'astro:env/server';

// サイトの中身を置いてある GitHub のリポジトリを、GitHub App として読み書きする

const API = 'https://api.github.com';
const OWNER = 'asasigure1209';
const NAME = 'homepage';
const REPO = `/repos/${OWNER}/${NAME}`;

/** 鍵がそろっているときだけ、保存できる */
export const canSave = Boolean(GITHUB_CLIENT_ID && GITHUB_PRIVATE_KEY);

async function request<T>(
  authorization: string,
  method: string,
  path: string,
  body?: unknown,
): Promise<T | undefined> {
  const response = await fetch(API + path, {
    method,
    headers: {
      accept: 'application/vnd.github+json',
      authorization,
      'user-agent': 'asasigure.com',
      'x-github-api-version': '2022-11-28',
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });
  if (response.status === 404) return;
  if (!response.ok) {
    throw new Error(
      `GitHub の ${method} ${path} が ${response.status} を返した`,
    );
  }
  return response.status === 204 ? undefined : response.json();
}

/** GitHub App であることを示す、10分で切れる印 */
function appToken() {
  // 1行に貼った鍵では、改行が \n という文字になっている
  const key = createPrivateKey(GITHUB_PRIVATE_KEY!.replaceAll('\\n', '\n'));
  const now = Math.floor(Date.now() / 1000);
  const text = [
    { alg: 'RS256', typ: 'JWT' },
    { iss: GITHUB_CLIENT_ID, iat: now - 60, exp: now + 540 },
  ]
    .map((part) => Buffer.from(JSON.stringify(part)).toString('base64url'))
    .join('.');
  const signature = createSign('RSA-SHA256').update(text).sign(key);
  return `${text}.${signature.toString('base64url')}`;
}

let saved: { token: string; until: number } | undefined;

/** このリポジトリの中身だけを読み書きできる、1時間で切れる鍵 */
async function installationToken() {
  if (saved && saved.until > Date.now()) return saved.token;
  const app = `Bearer ${appToken()}`;
  const installation = await request<{ id: number }>(
    app,
    'GET',
    `${REPO}/installation`,
  );
  if (!installation) throw new Error('GitHub App が、リポジトリに入っていない');
  const made = await request<{ token: string }>(
    app,
    'POST',
    `/app/installations/${installation.id}/access_tokens`,
    { repositories: [NAME], permissions: { contents: 'write' } },
  );
  if (!made) throw new Error('GitHub が鍵を出さなかった');
  saved = { token: made.token, until: Date.now() + 50 * 60 * 1000 };
  return made.token;
}

/** ないもの（404）は undefined で返す */
async function find<T>(method: string, path: string, body?: unknown) {
  const token = await installationToken();
  return request<T>(`Bearer ${token}`, method, path, body);
}

async function call<T>(method: string, path: string, body?: unknown) {
  const found = await find<T>(method, path, body);
  if (!found) throw new Error(`GitHub に ${path} がない`);
  return found;
}

export interface File {
  name: string;
  /** 中身が変わると、変わる */
  version: string;
  text: string;
}

export interface Snapshot {
  commit: string;
  tree: string;
  files: File[];
  /** .md のほかのファイルの、名前と版 */
  others: Map<string, string>;
}

/** main の、folder のすぐ下にある .md のファイル */
export async function readFolder(folder: string): Promise<Snapshot> {
  type Entry = {
    name: string;
    oid: string;
    object: { text?: string | null; isTruncated?: boolean };
  };
  type Answer = {
    errors?: unknown;
    data?: {
      repository?: {
        ref?: {
          target: {
            oid: string;
            tree: { oid: string };
            file?: { object: { entries: Entry[] } };
          };
        };
      };
    };
  };
  const { data, errors } = await call<Answer>('POST', '/graphql', {
    query: `query ($owner: String!, $name: String!, $folder: String!) {
      repository(owner: $owner, name: $name) {
        ref(qualifiedName: "refs/heads/main") {
          target {
            oid
            ... on Commit {
              tree { oid }
              file(path: $folder) {
                object { ... on Tree { entries { name oid object { ... on Blob { text isTruncated } } } } }
              }
            }
          }
        }
      }
    }`,
    variables: { owner: OWNER, name: NAME, folder },
  });
  const main = data?.repository?.ref?.target;
  // 一部だけ読めたものを使うと、記事がないと見まちがえて、上書きや削除をしてしまう
  if (!main || errors) {
    throw new Error(`main を読めない: ${JSON.stringify(errors)}`);
  }
  // ファイルをすべて消すと、フォルダもなくなる
  const entries = main.file?.object.entries ?? [];
  const isText = ({ name }: Entry) => name.endsWith('.md');
  return {
    commit: main.oid,
    tree: main.tree.oid,
    others: new Map(
      entries
        .filter((entry) => !isText(entry))
        .map(({ name, oid }) => [name, oid]),
    ),
    files: entries
      .filter(isText)
      .map(({ name, oid, object: { text, isTruncated } }) => {
        if (typeof text !== 'string' || isTruncated) {
          throw new Error(`${folder}/${name} を、終わりまで読めない`);
        }
        return { name, version: oid, text };
      }),
  };
}

const BRANCHES = 'post/';

/** 検査に出しているものがあるか。長く残っているものは、止まったとみなして片づける */
export async function isBusy(): Promise<boolean> {
  type Ref = { ref: string; object: { sha: string } };
  const refs = await call<Ref[]>(
    'GET',
    `${REPO}/git/matching-refs/heads/${BRANCHES}`,
  );
  const running = await Promise.all(
    refs.map(async ({ ref, object }) => {
      const commit = await call<{ committer: { date: string } }>(
        'GET',
        `${REPO}/git/commits/${object.sha}`,
      );
      const minutes = (Date.now() - Date.parse(commit.committer.date)) / 60_000;
      if (minutes < 30) return true;
      await find('DELETE', `${REPO}/git/${ref}`);
      return false;
    }),
  );
  return running.includes(true);
}

/** 変えるファイル。content がなければ消す */
export interface Change {
  path: string;
  content?: string | Uint8Array;
}

/** 中身から決まる、Git での版 */
export const versionOf = (content: Uint8Array) =>
  createHash('sha1')
    .update(`blob ${content.length}\0`)
    .update(content)
    .digest('hex');

type Made = { sha: string };

async function toEntry({ path, content }: Change) {
  const entry = { path, mode: '100644', type: 'blob' };
  if (content === undefined) return { ...entry, sha: null };
  if (typeof content === 'string') return { ...entry, content };
  // 文字でないものは、先に預けておく
  const { sha } = await call<Made>('POST', `${REPO}/git/blobs`, {
    content: Buffer.from(content).toString('base64'),
    encoding: 'base64',
  });
  return { ...entry, sha };
}

/**
 * ファイルの変更を、1つのコミットにまとめて検査に出す。
 * 検査に通ると、CI（.github/workflows/ci.yml）が main に入れる
 */
export async function submit(
  { commit: parent, tree: base }: Snapshot,
  changes: Change[],
  message: string,
): Promise<string> {
  const tree = await call<Made>('POST', `${REPO}/git/trees`, {
    base_tree: base,
    tree: await Promise.all(changes.map(toEntry)),
  });
  const commit = await call<Made>('POST', `${REPO}/git/commits`, {
    message,
    tree: tree.sha,
    parents: [parent],
  });
  await call('POST', `${REPO}/git/refs`, {
    ref: `refs/heads/${BRANCHES}${commit.sha}`,
    sha: commit.sha,
  });
  return commit.sha;
}

/** commit が、branch に含まれているか */
async function isIn(commit: string, branch: string) {
  const { status } = await call<{ status: string }>(
    'GET',
    `${REPO}/compare/${commit}...${branch}?per_page=1`,
  );
  return status === 'ahead' || status === 'identical';
}

/** submit したものが、どこまで進んだか */
export async function progressOf(commit: string) {
  // この処理が動いている版が、いま公開しているもの
  const live = process.env.VERCEL_GIT_COMMIT_SHA;
  if (live === commit) return 'live';

  // CI は、main に入れてからブランチを消す。逆の順に聞くと、その間を失敗と見まちがえる
  const branch = `${REPO}/git/ref/heads/${BRANCHES}${commit}`;
  const waiting = await find('GET', branch);
  if (!(await isIn(commit, 'main'))) {
    if (waiting) return 'checking';
    // main の進みは、少し遅れて見えることがある
    await new Promise((resolve) => setTimeout(resolve, 1500));
    if (!(await isIn(commit, 'main'))) return 'failed';
  }
  return live && (await isIn(commit, live)) ? 'live' : 'deploying';
}
