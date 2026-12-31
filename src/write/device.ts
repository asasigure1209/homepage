// ログインの Cookie は、ページから読めない。ログインした端末かどうかを、別に覚えておく
const KEY = 'asasigure:owner';

export function isOwnersDevice(): boolean {
  try {
    return localStorage.getItem(KEY) !== null;
  } catch {
    return false;
  }
}

export function rememberDevice(signedIn: boolean) {
  try {
    if (signedIn) localStorage.setItem(KEY, 'yes');
    else localStorage.removeItem(KEY);
  } catch {
    // 覚えられなくても、書く画面からは編集できる
  }
}
