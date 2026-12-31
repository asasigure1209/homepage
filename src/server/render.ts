import { processor, shikiConfig } from '../markdown';
import { tidy } from '../write/text';

/** 原稿を、サイトを作るときと同じ読み方で HTML にする */
export async function render(body: string) {
  const renderer = await processor.createRenderer({
    syntaxHighlight: 'shiki',
    shikiConfig,
  });
  const { code, metadata } = await renderer.render(tidy(body));
  return { html: code, localImages: metadata.localImagePaths };
}
