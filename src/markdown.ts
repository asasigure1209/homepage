import { satteri } from '@astrojs/markdown-satteri';
import type { Element, ElementContent } from 'hast';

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
  hastPlugins: [
    {
      name: 'figures',
      element: {
        filter: ['p'],
        // 写真だけの行は、段落から出して、下に添え書きを付ける
        visit(node, ctx) {
          const lines = toLines(node.children as ElementContent[]);
          if (!lines.some(onlyImage)) return;
          const blocks: Element[] = [];
          let text: ElementContent[] | undefined;
          for (const line of lines) {
            const image = onlyImage(line);
            if (image) {
              blocks.push(toFigure(image));
              text = undefined;
            } else if (text) {
              text.push(element('br'), ...line);
            } else if (line.some(isFilled)) {
              text = [...line];
              blocks.push(element('p', text));
            }
          }
          ctx.replaceNode(node, blocks);
        },
      },
    },
    {
      name: 'image-sizes',
      element: {
        filter: ['img'],
        // このサイトに置いた写真は、画面に合う大きさのものを届ける
        visit(node, ctx) {
          const src = decodeURI(String(node.properties.src));
          if (!ctx.data.astro?.localImagePaths.has(src)) return;
          ctx.setProperty(node, 'widths', [480, 960, 1440]);
          ctx.setProperty(node, 'sizes', '(min-width: 768px) 720px, 100vw');
        },
      },
    },
  ],
});

const element = (
  tagName: string,
  children: ElementContent[] = [],
  properties: Element['properties'] = {},
): Element => ({ type: 'element', tagName, properties, children });

const isFilled = (node: ElementContent) =>
  node.type !== 'text' || node.value.trim() !== '';

/** 段落の中身を、改行で分ける */
function toLines(nodes: ElementContent[]) {
  const lines: ElementContent[][] = [[]];
  for (const node of nodes) {
    if (node.type === 'element' && node.tagName === 'br') lines.push([]);
    else lines.at(-1)!.push(node);
  }
  return lines;
}

function onlyImage(line: ElementContent[]) {
  const [node, ...others] = line.filter(isFilled);
  if (others.length || node?.type !== 'element' || node.tagName !== 'img') {
    return;
  }
  return node;
}

function toFigure({ properties: { title, ...properties } }: Element) {
  return element('figure', [
    element('img', [], properties),
    ...(title
      ? [element('figcaption', [{ type: 'text', value: String(title) }])]
      : []),
  ]);
}

/** コードの色を、明るさの切り替えに合わせる */
export const shikiConfig = { theme: 'css-variables' } as const;
