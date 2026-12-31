import { rememberDevice } from './device';
import { storedDrafts } from './drafts';
import { sections } from './post';

// 書く画面の入り口。書きかけがあることを、種類ごとに知らせる

function drawNotes(rooms: HTMLElement) {
  for (const section of sections) {
    const stored = storedDrafts(section);
    const sent = stored.filter((draft) => draft.sent).length;
    const drafts = stored.length - sent;
    const parts = [
      // 終わったかどうかは、種類ごとのページが聞く。ここでは分からない
      sent && `確認中 ${sent}件`,
      drafts && `下書き ${drafts}件`,
    ].filter(Boolean);
    if (!parts.length) continue;
    const link = rooms.querySelector(`a[href="/write/${section}/"]`)!;
    link.querySelector('.sig-row__note')!.textContent = parts.join('・');
  }
}

const rooms = document.getElementById('rooms');
if (rooms) {
  rememberDevice(true);
  drawNotes(rooms);
}
