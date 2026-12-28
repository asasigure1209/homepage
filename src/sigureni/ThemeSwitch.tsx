export interface ThemeSwitchProps {
  /** 文字を出さず、つまみだけにする。読み上げ名は残る */
  iconOnly?: boolean;
}

/** 動きは theme.js が付ける。aria-checked も、読み込んだときに theme.js が合わせる */
export function ThemeSwitch({ iconOnly = false }: ThemeSwitchProps) {
  return (
    <button
      type="button"
      className={`sig-theme body${iconOnly ? ' sig-theme--icon' : ''}`}
      role="switch"
      aria-checked="false"
      aria-label={iconOnly ? 'ダークモード' : undefined}
    >
      {!iconOnly && 'ダークモード'}
      <span className="sig-theme__sky" aria-hidden="true">
        <span className="sig-theme__orb">
          <svg className="sig-theme__sun" viewBox="0 0 24 24">
            <circle cx="12" cy="12" r="4.5" fill="currentColor" />
            <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M18.7 5.3l-1.4 1.4M6.7 17.3l-1.4 1.4" />
          </svg>
          <svg className="sig-theme__moon" viewBox="0 0 24 24">
            <path
              d="M12 3c.13 0 .26 0 .39 0a7.5 7.5 0 0 0 7.92 12.45a9 9 0 1 1-8.31-12.45z"
              fill="currentColor"
            />
          </svg>
        </span>
      </span>
    </button>
  );
}
