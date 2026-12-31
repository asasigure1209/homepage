import { onlyPicture, takenOn } from './jpeg';
import { PICTURE_BYTES_MAX, PICTURE_SIDE_MAX, today } from './post';

// 選んだ写真を、端末の中で小さくする。描き直すので、位置情報などの撮影情報は消える

export interface Shrunk {
  blob: Blob;
  width: number;
  height: number;
  /** 撮影日。読めなければ空 */
  date: string;
}

const encode = (canvas: HTMLCanvasElement, type: string, quality: number) =>
  new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));

/** WebP にする。作れないブラウザでは JPEG にする */
async function toPhoto(canvas: HTMLCanvasElement, quality: number) {
  const webp = await encode(canvas, 'image/webp', quality);
  if (webp?.type === 'image/webp') return webp;
  const jpeg = await encode(canvas, 'image/jpeg', quality);
  return jpeg && onlyPicture(new Uint8Array(await jpeg.arrayBuffer()));
}

/** 開けない形式なら、投げる */
export async function shrink(file: Blob): Promise<Shrunk> {
  const head = new Uint8Array(await file.slice(0, 256 * 1024).arrayBuffer());
  const date = takenOn(head) ?? '';
  const image = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d')!;
  try {
    // 細かい写真は、容量に収まるまで、画質、大きさの順に下げる
    for (const side of [PICTURE_SIDE_MAX, 1600, 1280, 960]) {
      const scale = Math.min(1, side / Math.max(image.width, image.height));
      const width = Math.max(1, Math.round(image.width * scale));
      const height = Math.max(1, Math.round(image.height * scale));
      canvas.width = width;
      canvas.height = height;
      context.imageSmoothingQuality = 'high';
      // JPEG には透ける所がなく、そのままだと黒くなる
      context.fillStyle = '#fff';
      context.fillRect(0, 0, width, height);
      context.drawImage(image, 0, 0, width, height);
      for (const quality of [0.85, 0.75, 0.65]) {
        const blob = await toPhoto(canvas, quality);
        if (blob && blob.size <= PICTURE_BYTES_MAX) {
          return { blob, width, height, date: date <= today() ? date : '' };
        }
      }
    }
  } finally {
    image.close();
  }
  throw new Error('小さくできない');
}
