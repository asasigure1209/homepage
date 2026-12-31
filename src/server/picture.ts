import { PICTURE_SIDE_MAX } from '../write/post.ts';

// 送られてきた写真が、サイトに置いてよいものかを確かめる。
// 位置情報などの撮影情報は、公開のリポジトリに入れると履歴に残る。知っている部分だけでできた写真しか通さない

export interface Picture {
  bytes: Uint8Array;
  extension: 'webp' | 'jpg';
}

type Size = [width: number, height: number];

/** 撮影情報のない、大きすぎない写真なら、その種類を返す */
export function checkPicture(bytes: Uint8Array): Picture | undefined {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  for (const [extension, measure] of [
    ['webp', measureWebp],
    ['jpg', measureJpeg],
  ] as const) {
    let size;
    try {
      size = measure(bytes, view);
    } catch {
      // 途中で切れている
      return;
    }
    if (size?.every((side) => side > 0 && side <= PICTURE_SIDE_MAX)) {
      return { bytes, extension };
    }
  }
}

const textAt = (bytes: Uint8Array, start: number, length: number) =>
  String.fromCharCode(...bytes.subarray(start, start + length));

/** EXIF と XMP のほか、動く絵の部分も入れない */
const webpParts = new Set(['VP8X', 'ICCP', 'ALPH', 'VP8 ', 'VP8L']);

function measureWebp(bytes: Uint8Array, view: DataView): Size | undefined {
  if (textAt(bytes, 0, 4) !== 'RIFF' || textAt(bytes, 8, 4) !== 'WEBP') return;
  if (view.getUint32(4, true) + 8 !== bytes.length) return;
  let size: Size | undefined;
  for (let at = 12; at < bytes.length;) {
    const name = textAt(bytes, at, 4);
    const length = view.getUint32(at + 4, true);
    const start = at + 8;
    if (!webpParts.has(name) || start + length > bytes.length) return;
    if (name === 'VP8 ') {
      size = [
        view.getUint16(start + 6, true) & 0x3fff,
        view.getUint16(start + 8, true) & 0x3fff,
      ];
    }
    if (name === 'VP8L') {
      const bits = view.getUint32(start + 1, true);
      size = [(bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1];
    }
    at = start + length + (length % 2);
  }
  return size;
}

/** APP0（JFIF）、APP2（色）、APP14（色）のほかは、撮影情報や書き込みの入る所 */
const isPlainJpegPart = (marker: number) =>
  (marker >= 0xc0 && marker <= 0xdf) || [0xe0, 0xe2, 0xee].includes(marker);

function measureJpeg(bytes: Uint8Array, view: DataView): Size | undefined {
  if (view.getUint16(0) !== 0xffd8) return;
  let size: Size | undefined;
  for (let at = 2; ;) {
    if (bytes[at] !== 0xff) return;
    const marker = bytes[at + 1];
    // 終わりのあとに、別のものが付いていてはいけない
    if (marker === 0xd9) return at + 2 === bytes.length ? size : undefined;
    const length = view.getUint16(at + 2);
    if (!isPlainJpegPart(marker)) return;
    // APP2 には、色のほかに、別の写真を足す書き方がある
    if (marker === 0xe2 && textAt(bytes, at + 4, 11) !== 'ICC_PROFILE') return;
    if (
      marker >= 0xc0 &&
      marker <= 0xcf &&
      ![0xc4, 0xc8, 0xcc].includes(marker)
    ) {
      size = [view.getUint16(at + 7), view.getUint16(at + 5)];
    }
    at += 2 + length;
    if (marker !== 0xda) continue;
    // 絵の中身。次の印まで進む
    while (
      bytes[at] !== 0xff ||
      bytes[at + 1] === 0 ||
      (bytes[at + 1] >= 0xd0 && bytes[at + 1] <= 0xd7)
    ) {
      if (++at >= bytes.length) return;
    }
  }
}
