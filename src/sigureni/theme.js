// <head> で読み込む。最初の表示の前に明るさを決めるため、module にしない
{
  const root = document.documentElement;
  const { key } = document.currentScript.dataset;
  const device = matchMedia('(prefers-color-scheme: dark)');
  const deviceTheme = () => (device.matches ? 'dark' : 'light');

  // スイッチで選んだ明るさ。null の間は端末の設定に従う
  let chosen = null;
  try {
    const saved = localStorage.getItem(key);
    if (saved === 'light' || saved === 'dark') chosen = saved;
  } catch {
    // 保存を禁じている端末では、端末の設定に従う
  }

  const apply = () => {
    const theme = chosen ?? deviceTheme();
    root.dataset.theme = theme;
    for (const button of document.querySelectorAll('.sig-theme')) {
      button.setAttribute('aria-checked', String(theme === 'dark'));
    }
  };

  apply();
  document.addEventListener('DOMContentLoaded', apply);
  device.addEventListener('change', apply);
  document.addEventListener('click', (event) => {
    if (!event.target.closest('.sig-theme')) return;
    const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
    chosen = next === deviceTheme() ? null : next;
    try {
      if (chosen) localStorage.setItem(key, chosen);
      else localStorage.removeItem(key);
    } catch {
      // 保存できなくても、このページの表示は切り替える
    }
    apply();
  });
}
