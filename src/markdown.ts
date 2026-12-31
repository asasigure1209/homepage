import { satteri } from '@astrojs/markdown-satteri';

// 記事の Markdown の読み方。サイトを作るときと、書く画面の見た目の確認で、同じものを使う

export const processor = satteri({
  mdastPlugins: [
    {
      name: 'line-breaks',
      // 原稿の改行を、そのまま改行にする
      text(node, ctx) {
        const lines = node.value.split('\n');
        if (lines.length < 2) return;
        ctx.replaceNode(
          node,
          lines.flatMap((value, i) => [
            ...(i ? [{ type: 'break' as const }] : []),
            { type: 'text' as const, value },
          ]),
        );
      },
    },
  ],
});

/** コードの色を、明るさの切り替えに合わせる */
export const shikiConfig = { theme: 'css-variables' } as const;
