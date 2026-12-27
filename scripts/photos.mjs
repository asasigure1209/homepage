// 写真に、撮影場所などの情報（EXIF・XMP・IPTC）が残っていないかを調べる。
// --clean を付けると、向きを直してから情報を消して上書きする。
import { existsSync } from 'node:fs';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const PHOTO = new Set([
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.avif',
  '.tif',
  '.tiff',
]);
const UNREADABLE = new Set(['.heic', '.heif', '.mov', '.mp4', '.m4v']);

async function files(dir) {
  if (!existsSync(dir)) return []; // 空のフォルダは Git に残らない
  const entries = await readdir(dir, { recursive: true, withFileTypes: true });
  return entries
    .filter((e) => e.isFile())
    .map((e) => join(e.parentPath, e.name));
}

/** @returns {Promise<{ file: string, reason: string }[]>} */
export async function findProblems(dirs, { clean = false } = {}) {
  const problems = [];
  for (const file of (await Promise.all(dirs.map(files))).flat()) {
    const ext = extname(file).toLowerCase();
    if (UNREADABLE.has(ext)) {
      problems.push({
        file,
        reason: '中身を確かめられない形式です。写真は JPEG に変えてください',
      });
    }
    if (!PHOTO.has(ext)) continue;
    const input = await readFile(file);
    const { exif, xmp, iptc } = await sharp(input).metadata();
    if (!exif && !xmp && !iptc) continue;
    if (clean) {
      await writeFile(file, await sharp(input).autoOrient().toBuffer());
    } else {
      problems.push({
        file,
        reason: '撮影情報が残っています。npm run photos:clean で消せます',
      });
    }
  }
  return problems;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const problems = await findProblems(['src', 'public'], {
    clean: process.argv.includes('--clean'),
  });
  for (const { file, reason } of problems) console.error(`${file}: ${reason}`);
  process.exitCode = problems.length ? 1 : 0;
}
