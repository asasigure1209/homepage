import type { Page } from '@playwright/test';
import { seal } from '../src/server/seal';
import { keys } from './keys';

export const OWNER = 31458031;
export const SESSION = '__Host-session';
export const DAY = 24 * 60 * 60;

/** GitHub の画面を通らずに、ログイン済みの Cookie を渡す */
export const giveSession = (page: Page, id = OWNER, seconds = DAY) =>
  page.context().addCookies([
    {
      name: SESSION,
      value: seal(id, seconds, 'session', keys.SESSION_SECRET),
      domain: 'localhost',
      path: '/',
      secure: true,
    },
  ]);
