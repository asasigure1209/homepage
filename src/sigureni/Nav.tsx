import type { ReactNode } from 'react';

export interface NavProps {
  name: string;
  href: string;
  logo?: ReactNode;
  links?: { label: string; href: string; current?: boolean }[];
  /** links の読み上げ名 */
  linksLabel?: string;
  /** 狭い画面で、links と children の代わりに出すもの。Menu など */
  menu?: ReactNode;
  /** 右端に置くもの。ThemeSwitch など */
  children?: ReactNode;
}

export function Nav({
  name,
  href,
  logo,
  links = [],
  linksLabel,
  menu,
  children,
}: NavProps) {
  return (
    <header className={menu ? 'sig-nav sig-nav--folds' : 'sig-nav'}>
      <a className="sig-nav__name heading" href={href}>
        {logo}
        <span>{name}</span>
      </a>
      <div className="sig-nav__open">
        {links.length > 0 && (
          <nav className="sig-nav__links body" aria-label={linksLabel}>
            {links.map(({ label, href, current }) => (
              <a key={href} href={href} aria-current={current && 'page'}>
                {label}
              </a>
            ))}
          </nav>
        )}
        {children}
      </div>
      {menu && <div className="sig-nav__folded">{menu}</div>}
    </header>
  );
}
