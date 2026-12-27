import type { ReactNode } from 'react';

export interface NavProps {
  name: string;
  href: string;
  logo?: ReactNode;
  links?: { label: string; href: string; current?: boolean }[];
  /** 右端に置くもの。Menu など */
  children?: ReactNode;
}

export function Nav({ name, href, logo, links = [], children }: NavProps) {
  return (
    <header className="sig-nav">
      <a className="sig-nav__name heading" href={href}>
        {logo}
        <span>{name}</span>
      </a>
      {links.length > 0 && (
        <nav className="sig-nav__links body">
          {links.map(({ label, href, current }) => (
            <a key={href} href={href} aria-current={current && 'page'}>
              {label}
            </a>
          ))}
        </nav>
      )}
      {children}
    </header>
  );
}
