import { generateKeyPairSync } from 'node:crypto';

/** 本物の鍵ではない。検査のためだけの値 */
export const keys = {
  GITHUB_CLIENT_ID: 'test-client-id',
  GITHUB_CLIENT_SECRET: 'test-client-secret',
  // Vercel に1行で貼ったときと同じ形
  GITHUB_PRIVATE_KEY: generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs1', format: 'pem' },
  }).privateKey.replaceAll('\n', '\\n'),
  SESSION_SECRET: 'test-session-secret-0123456789abcdef',
};
