import type { ReactNode } from 'react';

export interface LeadProps {
  /** 必ず渡す。.astro のスロットは型検査から見えないため、型では省ける */
  scene?: ReactNode;
  eyebrow: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
}

export function Lead({
  scene,
  eyebrow,
  title,
  description,
  action,
}: LeadProps) {
  return (
    <section className="sig-lead sig-enter">
      <div className="sig-hero">{scene}</div>
      <div className="sig-lead__text">
        <p className="caption sig-muted">{eyebrow}</p>
        <h1 className="title">{title}</h1>
        {description && <p className="caption sig-muted">{description}</p>}
        {action && <div className="sig-lead__action">{action}</div>}
      </div>
    </section>
  );
}
