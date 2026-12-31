import { defineConfig } from '@playwright/test';
import { keys } from './tests/keys';

const PORT = 4321;
const phone = { width: 360, height: 740 };
const desktop = { width: 1280, height: 800 };

export default defineConfig({
  testDir: 'tests',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    // 現れる途中の薄い文字を axe が調べないよう、動きを止める
    contextOptions: { reducedMotion: 'reduce' },
    trace: 'retain-on-failure',
    launchOptions: { executablePath: process.env.CHROMIUM_PATH },
  },
  webServer: {
    command: `node --import ./tests/fake-github.mjs scripts/preview.mjs --port ${PORT}`,
    env: keys,
    port: PORT,
    // 前のビルドの関数を持ったままのサーバーを、使い回さない
    reuseExistingServer: false,
  },
  projects: [
    { name: 'phone-light', use: { viewport: phone, colorScheme: 'light' } },
    { name: 'phone-dark', use: { viewport: phone, colorScheme: 'dark' } },
    { name: 'desktop-light', use: { viewport: desktop, colorScheme: 'light' } },
    { name: 'desktop-dark', use: { viewport: desktop, colorScheme: 'dark' } },
  ],
});
