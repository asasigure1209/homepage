import type { ReactNode } from 'react';
import { Tag } from './Tag.tsx';

export type LeadProps = {
  /** 必ず渡す。.astro のスロットは型検査から見えないため、型では省ける */
  scene?: ReactNode;
  title: string;
  /** ページ名を兼ねるときは h1。ページの途中に置くときは h2 か h3 にすると、題名が小さくなる */
  heading?: 'h1' | 'h2' | 'h3';
  /** 3文まで */
  description?: ReactNode;
  /** 日付など */
  note?: string;
  action?: ReactNode;
} & (
  | { /** 題名の上の補足 */ eyebrow: string; kind?: undefined }
  | {
      /** 補足の代わりに、分類を札で見せる */ kind: string;
      eyebrow?: undefined;
    }
);

export function Lead({
  scene,
  eyebrow,
  kind,
  title,
  heading: Heading = 'h1',
  description,
  note,
  action,
}: LeadProps) {
  return (
    <section className="sig-lead sig-enter">
      <div className="sig-hero">{scene}</div>
      <div className="sig-lead__text">
        {kind ? (
          <p>
            <Tag>{kind}</Tag>
          </p>
        ) : (
          <p className="caption sig-muted">{eyebrow}</p>
        )}
        <Heading className={Heading === 'h1' ? 'page-title' : 'title'}>
          {title}
        </Heading>
        {description && <p className="reading sig-soft">{description}</p>}
        {note && <p className="caption sig-muted">{note}</p>}
        {action && <div className="sig-lead__action">{action}</div>}
      </div>
    </section>
  );
}
