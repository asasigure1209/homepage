import sharp from 'sharp';

/** 検査に使う写真。スマホで撮ったものと同じく、撮影日と位置情報を持つ */
export const phonePhoto = ({
  width = 2400,
  height = 1600,
  color = '#7fa3bf',
  taken = '2026:06:14 10:20:30',
  orientation = 1,
} = {}) =>
  sharp({ create: { width, height, channels: 3, background: color } })
    .jpeg()
    .withExif({
      IFD2: { DateTimeOriginal: taken },
      IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '1/1 2/1 3/1' },
    })
    .withMetadata({ orientation })
    .toBuffer();

/** 縮めたあとの写真 */
export const cleanPhoto = (color = '#7fa3bf') =>
  sharp({ create: { width: 60, height: 40, channels: 3, background: color } })
    .webp()
    .toBuffer();
