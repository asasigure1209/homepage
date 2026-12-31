import assert from 'node:assert/strict';
import { test } from 'node:test';
import sharp from 'sharp';
import { checkPicture } from '../src/server/picture.ts';
import { onlyPicture, takenOn } from '../src/write/jpeg.ts';

const plain = (width = 60, height = 40, channels = 3) =>
  sharp({ create: { width, height, channels, background: '#7fa3bf' } });
const check = async (image) =>
  checkPicture(new Uint8Array(await image.toBuffer()))?.extension;
const exif = { IFD2: { DateTimeOriginal: '2026:06:14 10:20:30' } };

test('撮影情報のない写真は、どの書き方でも通る', async () => {
  assert.equal(await check(plain().webp()), 'webp');
  assert.equal(await check(plain().webp({ lossless: true })), 'webp');
  assert.equal(await check(plain(60, 40, 4).webp()), 'webp');
  assert.equal(await check(plain().withIccProfile('p3').webp()), 'webp');
  assert.equal(await check(plain().jpeg()), 'jpg');
  assert.equal(await check(plain().jpeg({ progressive: true })), 'jpg');
  assert.equal(await check(plain().withIccProfile('p3').jpeg()), 'jpg');
  assert.equal(await check(plain(1920, 1920).webp()), 'webp');
});

test('撮影情報の残った写真は断る', async () => {
  const xmp = '<x:xmpmeta xmlns:x="adobe:ns:meta/"></x:xmpmeta>';
  assert.equal(await check(plain().withExif(exif).webp()), undefined);
  assert.equal(await check(plain().withExif(exif).jpeg()), undefined);
  assert.equal(await check(plain().withXmp(xmp).webp()), undefined);
  assert.equal(await check(plain().withXmp(xmp).jpeg()), undefined);
});

test('ほかの形式、大きすぎるもの、余分や欠けのあるものは断る', async () => {
  assert.equal(await check(plain().png()), undefined);
  assert.equal(await check(plain(1921, 40).webp()), undefined);
  assert.equal(await check(plain(40, 1921).jpeg()), undefined);
  for (const image of [plain().webp(), plain().jpeg()]) {
    const bytes = new Uint8Array(await image.toBuffer());
    assert.ok(checkPicture(bytes));
    assert.equal(checkPicture(new Uint8Array([...bytes, 0, 0])), undefined);
    for (let length = 0; length < bytes.length; length += 7) {
      assert.equal(checkPicture(bytes.slice(0, length)), undefined);
    }
  }
});

test('JPEG から、撮影情報だけを除く', async () => {
  for (const image of [plain(), plain().withExif(exif)]) {
    const bytes = await image.withIccProfile('p3').jpeg().toBuffer();
    const rest = await onlyPicture(new Uint8Array(bytes)).arrayBuffer();
    assert.ok(checkPicture(new Uint8Array(rest)));
    const { icc } = await sharp(rest).metadata();
    assert.ok(icc);
    const pixels = (input) => sharp(input).raw().toBuffer();
    assert.deepEqual(await pixels(rest), await pixels(bytes));
  }
});

test('撮影日だけを読む', async () => {
  const read = async (image) => takenOn(new Uint8Array(await image.toBuffer()));
  assert.equal(await read(plain().withExif(exif).jpeg()), '2026-06-14');
  assert.equal(await read(plain().jpeg()), undefined);
  assert.equal(await read(plain().png()), undefined);
  const unset = { IFD2: { DateTimeOriginal: '0000:00:00 00:00:00' } };
  assert.equal(await read(plain().withExif(unset).jpeg()), undefined);
  // 途中で切れていても、止まらない
  const bytes = new Uint8Array(await plain().withExif(exif).jpeg().toBuffer());
  for (let length = 0; length < 300; length++) takenOn(bytes.slice(0, length));
});

test('大きいほうから並べる書き方（MM）の撮影日も読む', () => {
  const text = '2025:12:31 23:59:59\0';
  const tiff = new DataView(new ArrayBuffer(64));
  tiff.setUint32(0, 0x4d4d002a);
  tiff.setUint32(4, 8);
  tiff.setUint16(8, 1);
  [0x8769, 4].forEach((value, i) => tiff.setUint16(10 + i * 2, value));
  tiff.setUint32(14, 1);
  tiff.setUint32(18, 26);
  tiff.setUint16(26, 1);
  [0x9003, 2].forEach((value, i) => tiff.setUint16(28 + i * 2, value));
  tiff.setUint32(32, 20);
  tiff.setUint32(36, 44);
  [...text].forEach((letter, i) => tiff.setUint8(44 + i, letter.charCodeAt()));
  const body = [...'Exif\0\0'].map((letter) => letter.charCodeAt());
  body.push(...new Uint8Array(tiff.buffer));
  const length = body.length + 2;
  const jpeg = [0xff, 0xd8, 0xff, 0xe1, length >> 8, length & 255, ...body];
  assert.equal(takenOn(new Uint8Array(jpeg)), '2025-12-31');
});
