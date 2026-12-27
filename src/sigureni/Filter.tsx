export interface FilterProps {
  /** 読み上げ名 */
  label: string;
  kinds: string[];
  /** 絞り込む List の id */
  controls: string;
}

/** 動きは filter.ts が付ける。置いたページで読み込む */
export function Filter({ label, kinds, controls }: FilterProps) {
  // null を返すと、Astro が React の部品だと見分けられない
  if (kinds.length < 2) return <></>;
  return (
    <div
      className="sig-filter"
      role="group"
      aria-label={label}
      aria-controls={controls}
    >
      <button type="button" className="body" value="" aria-pressed="true">
        すべて
      </button>
      {kinds.map((kind) => (
        <button
          key={kind}
          type="button"
          className="body"
          value={kind}
          aria-pressed="false"
        >
          {kind}
        </button>
      ))}
    </div>
  );
}
