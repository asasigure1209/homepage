import type { ReactNode } from 'react';
import { Tag } from './Tag.tsx';

export function FeatureList({ children }: { children?: ReactNode }) {
  return <div className="sig-features">{children}</div>;
}

export interface FeatureProps {
  href: string;
  title: string;
  kind: string;
  /** 必ず渡す。.astro のスロットは型検査から見えないため、型では省ける */
  scene?: ReactNode;
  /** 紹介文。4行まで */
  children?: ReactNode;
}

export function Feature({ href, title, kind, scene, children }: FeatureProps) {
  return (
    <a className="sig-feature" href={href}>
      <div className="sig-hero">{scene}</div>
      <p>
        <Tag>{kind}</Tag>
      </p>
      <p className="heading">{title}</p>
      <p className="reading sig-soft">{children}</p>
    </a>
  );
}
