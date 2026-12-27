import type { ReactNode } from 'react';

export interface MenuProps {
  /** ボタンの読み上げ名 */
  label: string;
  /** ページの中で重ならない名前 */
  id: string;
  /** d は 24×24 の線アイコンのパス */
  items: { label: string; href: string; d: string; current?: boolean }[];
  /** 項目の下に置くもの。ThemeSwitch など */
  children?: ReactNode;
}

export function Menu({ label, id, items, children }: MenuProps) {
  const anchor = `--sig-${id}`;
  return (
    <>
      <button
        type="button"
        className="sig-menu-button"
        aria-label={label}
        popoverTarget={id}
        style={{ anchorName: anchor }}
      >
        <svg className="sig-icon" viewBox="0 0 24 24" aria-hidden="true">
          <path className="sig-menu-button__open" d="M4 6h16M4 12h16M4 18h16" />
          <path className="sig-menu-button__close" d="M18 6L6 18M6 6l12 12" />
        </svg>
      </button>
      <div
        className="sig-menu"
        id={id}
        popover="auto"
        style={{ positionAnchor: anchor }}
      >
        <nav aria-label={label}>
          <ul role="list">
            {items.map(({ label, href, d, current }) => (
              <li key={href}>
                <a
                  className="sig-menu__item body"
                  href={href}
                  aria-current={current && 'page'}
                >
                  <svg
                    className="sig-icon"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <path d={d} />
                  </svg>
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        {children}
      </div>
    </>
  );
}
