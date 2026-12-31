import assert from 'node:assert/strict';
import { test } from 'node:test';
import { seal, unseal } from '../src/server/seal.ts';

const secret = 'a'.repeat(32);
const DAY = 24 * 60 * 60;

test('封をした値は、同じ鍵と使い道でだけ開けられる', () => {
  const sealed = seal({ state: 'abc' }, 60, 'login', secret);
  assert.deepEqual(unseal(sealed, 'login', secret), { state: 'abc' });
  assert.equal(unseal(sealed, 'session', secret), undefined);
  assert.equal(unseal(sealed, 'login', 'b'.repeat(32)), undefined);
  assert.ok(!Buffer.from(sealed, 'base64url').includes('abc'));
});

test('期限が来たら、開けられない', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: 0 });
  const sealed = seal(1, 30 * DAY, 'session', secret);
  t.mock.timers.setTime((30 * DAY - 1) * 1000);
  assert.equal(unseal(sealed, 'session', secret), 1);
  t.mock.timers.setTime(30 * DAY * 1000);
  assert.equal(unseal(sealed, 'session', secret), undefined);
});

test('どこを書き換えても、切り詰めても、開けられない', () => {
  const sealed = Buffer.from(seal(1, 60, 'session', secret), 'base64url');
  for (let i = 0; i < sealed.length; i++) {
    const changed = Buffer.from(sealed);
    changed[i] ^= 1;
    assert.equal(
      unseal(changed.toString('base64url'), 'session', secret),
      undefined,
    );
    assert.equal(
      unseal(sealed.subarray(0, i).toString('base64url'), 'session', secret),
      undefined,
    );
  }
});
