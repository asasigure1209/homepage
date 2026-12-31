// ビルドしたものを、Vercel と同じ振り分け（.vercel/output/config.json）で手元に出す。
// @astrojs/vercel では astro preview が使えないため、代わりに使う
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

const { values } = parseArgs({
  options: { port: { type: 'string', default: '4321' } },
});
const output = resolve('.vercel/output');
const root = join(output, 'static');
const { routes } = JSON.parse(readFileSync(join(output, 'config.json')));
const types = {
  '.css': 'text/css',
  '.html': 'text/html; charset=utf-8',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
};

const functions = {};
async function load(name) {
  if (!functions[name]) {
    const dir = join(output, 'functions', `${name}.func`);
    const { handler } = JSON.parse(readFileSync(join(dir, '.vc-config.json')));
    functions[name] = import(pathToFileURL(join(dir, handler)).href);
  }
  return (await functions[name]).default;
}

function find(path) {
  const file = resolve(root, `.${decodeURIComponent(path)}`);
  if (file !== root && !file.startsWith(root + sep)) return;
  return [file, join(file, 'index.html')].find(
    (candidate) => existsSync(candidate) && statSync(candidate).isFile(),
  );
}

async function answer(req, res) {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const extra = {};
  const sendFile = (file, status) => {
    res.writeHead(status, {
      ...extra,
      'content-type': types[extname(file)] ?? 'application/octet-stream',
    });
    createReadStream(file).pipe(res);
  };

  for (const route of routes) {
    if (route.handle === 'filesystem') {
      const file = find(url.pathname);
      if (file) return sendFile(file, 200);
      continue;
    }
    if (!new RegExp(route.src).test(url.pathname)) continue;
    if (route.continue) {
      Object.assign(extra, route.headers);
      continue;
    }
    if (route.dest.startsWith('/')) {
      return sendFile(join(root, route.dest), route.status ?? 200);
    }

    const app = await load(route.dest);
    const hasBody = !['GET', 'HEAD'].includes(req.method);
    const response = await app.fetch(
      new Request(url, {
        method: req.method,
        headers: req.headers,
        body: hasBody ? Readable.toWeb(req) : undefined,
        duplex: 'half',
      }),
    );
    // Set-Cookie は、ひとつずつ分けて送る
    const headers = { ...extra, ...Object.fromEntries(response.headers) };
    const cookies = response.headers.getSetCookie();
    if (cookies.length) headers['set-cookie'] = cookies;
    res.writeHead(response.status, headers);
    if (!response.body) return res.end();
    return pipeline(Readable.fromWeb(response.body), res);
  }
  res.writeHead(404).end();
}

createServer((req, res) =>
  answer(req, res).catch((error) => {
    console.error(error);
    if (!res.headersSent) res.writeHead(500);
    res.end();
  }),
).listen(Number(values.port), 'localhost', () =>
  console.log(`http://localhost:${values.port}`),
);
