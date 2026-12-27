import type { ReactNode } from 'react';
import { Tag } from './Tag.tsx';

export interface ListProps {
  /** 広い画面で3列にする */
  wide?: boolean;
  /** Filter の controls に渡す id */
  id?: string;
  children?: ReactNode;
}

// role を書くのは、点を消した一覧を Safari が一覧と読まないため
export function List({ wide, id, children }: ListProps) {
  return (
    <ul
      role="list"
      id={id}
      className={wide ? 'sig-list sig-list--wide' : 'sig-list'}
    >
      {children}
    </ul>
  );
}

export interface ListItemProps {
  href: string;
  title: string;
  note: string;
  kind?: string;
  /** 表紙。sig-row__cover を付けた絵か写真 */
  children?: ReactNode;
}

export function ListItem({ href, title, note, kind, children }: ListItemProps) {
  return (
    <li data-kind={kind}>
      <a className="sig-row" href={href}>
        {children}
        <div className="sig-row__text">
          {kind && <Tag>{kind}</Tag>}
          <p className="body">{title}</p>
          <p className="sig-row__note caption sig-muted">{note}</p>
        </div>
      </a>
    </li>
  );
}
