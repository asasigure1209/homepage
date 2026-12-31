// 検査用の GitHub。サーバーの処理が GitHub に聞くところを、代わりに答える。
// 「この人としてログインしますか」の画面の代わりは login.spec.ts にある
import { createHash } from 'node:crypto';
import { answerForRepository } from './fake-repository.mjs';

const { GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET } = process.env;
const realFetch = globalThis.fetch;

globalThis.fetch = async (input, init) => {
  const { href } = new URL(input);

  if (href === 'https://github.com/login/oauth/access_token') {
    const sent = init.body;
    // code は「利用者番号.code_challenge」。login.spec.ts が作る
    const [id, challenge] = sent.get('code').split('.');
    const verified =
      createHash('sha256')
        .update(sent.get('code_verifier'))
        .digest('base64url') === challenge;
    const known =
      sent.get('client_id') === GITHUB_CLIENT_ID &&
      sent.get('client_secret') === GITHUB_CLIENT_SECRET;
    // JSON で欲しいと言わないと、別の形で返ってくる
    if (init.headers.accept !== 'application/json') {
      return new Response('error=bad_verification_code');
    }
    // GitHub は、断るときも 200 で返す
    return Response.json(
      verified && known
        ? { access_token: `token-${id}`, token_type: 'bearer' }
        : { error: 'bad_verification_code' },
    );
  }

  if (href === 'https://api.github.com/user') {
    const id = init.headers.authorization.replace('Bearer token-', '');
    // GitHub は、名乗らない相手を断る
    if (!init.headers['user-agent']) return new Response(null, { status: 403 });
    if (id === '500') return new Response(null, { status: 500 });
    return Response.json({ id: Number(id) });
  }

  const { host, pathname } = new URL(input);
  if (host === 'api.github.com') return answerForRepository(pathname, init);

  return realFetch(input, init);
};
