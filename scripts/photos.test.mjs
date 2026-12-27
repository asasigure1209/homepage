import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, test } from 'node:test';
import sharp from 'sharp';
import { findProblems } from './photos.mjs';

let dir;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'photos-'));
});
afterEach(() => rm(dir, { recursive: true }));

const photo = () =>
  sharp({
    create: { width: 40, height: 20, channels: 3, background: '#7fa3bf' },
  }).jpeg();
const withGps = (orientation = 1) =>
  photo()
    .withExif({ IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '1/1 2/1 3/1' } })
    .withMetadata({ orientation });

test('撮影情報のない写真は通る', async () => {
  await photo().toFile(join(dir, 'ok.jpg'));
  assert.deepEqual(await findProblems([dir]), []);
});

test('位置情報の残った写真を見つける', async () => {
  await withGps().toFile(join(dir, 'gps.JPG'));
  assert.equal((await findProblems([dir])).length, 1);
});

test('clean で情報が消え、縦向きの写真は縦のまま残る', async () => {
  const file = join(dir, 'gps.jpg');
  await withGps(6).toFile(file);
  await findProblems([dir], { clean: true });
  assert.deepEqual(await findProblems([dir]), []);
  const { width, height } = await sharp(file).metadata();
  assert.deepEqual([width, height], [20, 40]);
});

test('確かめられない形式は止める', async () => {
  await writeFile(join(dir, 'iphone.HEIC'), '');
  assert.equal((await findProblems([dir], { clean: true })).length, 1);
});
