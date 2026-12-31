/** 記事のページから、本文を除く。題名などの枠は残す */
export const withoutBody = (html) =>
  html.replace(/(<article[^]*?<\/header>)[^]*(<footer[^]*<\/article>)/, '$1$2');
