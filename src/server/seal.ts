import {
  createCipheriv,
  createDecipheriv,
  hkdfSync,
  randomBytes,
} from 'node:crypto';

/** 何のために封をしたか。別の使い道のものは、開けられない */
type Purpose = 'login' | 'session';

const keyFor = (secret: string, purpose: Purpose) =>
  Buffer.from(hkdfSync('sha256', secret, '', purpose, 32));

const now = () => Math.floor(Date.now() / 1000);

/** 値を、中身を読むことも書き換えることもできない、期限つきの文字列にする */
export function seal(
  value: unknown,
  seconds: number,
  purpose: Purpose,
  secret: string,
): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', keyFor(secret, purpose), iv);
  const text = JSON.stringify({ value, until: now() + seconds });
  return Buffer.concat([
    iv,
    cipher.update(text, 'utf8'),
    cipher.final(),
    cipher.getAuthTag(),
  ]).toString('base64url');
}

/** 期限切れ、書き換え、別の鍵、別の使い道なら undefined */
export function unseal(
  sealed: string | undefined,
  purpose: Purpose,
  secret: string,
): unknown {
  if (!sealed) return;
  try {
    const bytes = Buffer.from(sealed, 'base64url');
    const decipher = createDecipheriv(
      'aes-256-gcm',
      keyFor(secret, purpose),
      bytes.subarray(0, 12),
      { authTagLength: 16 },
    );
    decipher.setAuthTag(bytes.subarray(-16));
    const text = Buffer.concat([
      decipher.update(bytes.subarray(12, -16)),
      decipher.final(),
    ]).toString('utf8');
    const { value, until } = JSON.parse(text);
    return until > now() ? value : undefined;
  } catch {
    return;
  }
}
