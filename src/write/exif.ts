// 写真のファイルから、撮影日だけを読む

/** JPEG に書かれた撮影日（YYYY-MM-DD）。書かれていなければ undefined */
export function takenOn(bytes: Uint8Array): string | undefined {
  try {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const tiff = findTiff(view);
    if (tiff === undefined) return;
    const text = originalDate(
      new DataView(view.buffer, view.byteOffset + tiff),
    );
    const [, year, month, day] =
      /^(\d{4}):(\d\d):(\d\d) /.exec(text ?? '') ?? [];
    const date = `${year}-${month}-${day}`;
    return Number.isNaN(Date.parse(date)) ? undefined : date;
  } catch {
    // 途中で切れているか、書き方が違う
    return;
  }
}

/** 撮影情報（TIFF の形）が始まる所 */
function findTiff(view: DataView) {
  if (view.getUint16(0) !== 0xffd8) return;
  for (let at = 2; view.getUint8(at) === 0xff;) {
    const marker = view.getUint8(at + 1);
    // ここから先は、絵の中身
    if (marker === 0xda) return;
    // 「Exif」と、0 が2つ
    if (marker === 0xe1 && view.getUint32(at + 4) === 0x45786966)
      return at + 10;
    at += 2 + view.getUint16(at + 2);
  }
}

const EXIF = 0x8769;
const DATE_TIME_ORIGINAL = 0x9003;

function originalDate(view: DataView) {
  const little = view.getUint16(0) === 0x4949;
  /** 表の中から、tag の値か、値のある所を探す */
  const find = (table: number, tag: number) => {
    const count = view.getUint16(table, little);
    for (let index = 0; index < count; index++) {
      const entry = table + 2 + index * 12;
      if (view.getUint16(entry, little) === tag) {
        return view.getUint32(entry + 8, little);
      }
    }
  };
  const exif = find(view.getUint32(4, little), EXIF);
  const start = exif && find(exif, DATE_TIME_ORIGINAL);
  if (!start) return;
  return Array.from({ length: 19 }, (_, index) =>
    String.fromCharCode(view.getUint8(start + index)),
  ).join('');
}
