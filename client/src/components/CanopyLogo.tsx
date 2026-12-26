import React from 'react';

interface CanopyLogoProps {
  /** Pixel height/width of the emblem mark */
  size?: number;
  /** Hide wordmark when used in compact spaces */
  iconOnly?: boolean;
  /** Force light-on-dark wordmark inside the dark meeting stage */
  onDark?: boolean;
}

/**
 * Original Canopy brand mark: two layered botanical arches sheltering a warm sunlit node,
 * representing a calm, private space where people meet under one roof.
 */
export const CanopyLogo: React.FC<CanopyLogoProps> = ({
  size = 30,
  iconOnly = false,
  onDark = false,
}) => {
  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <svg
        width={size}
        height={size}
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          width="36"
          height="36"
          rx="10"
          fill={onDark ? '#1a382e' : 'var(--accent)'}
        />
        {/* Outer canopy arch */}
        <path
          d="M8.5 23.5C8.5 16.5964 12.7533 11 18 11C23.2467 11 27.5 16.5964 27.5 23.5"
          stroke={onDark ? '#58cfa9' : '#f7f6f2'}
          strokeWidth="2.6"
          strokeLinecap="round"
        />
        {/* Inner sheltering curve */}
        <path
          d="M12.5 23.5C12.5 19.3579 14.9624 16 18 16C21.0376 16 23.5 19.3579 23.5 23.5"
          stroke={onDark ? '#f1f4f2' : '#cbead9'}
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        {/* Warm sunlit node beneath the canopy */}
        <circle cx="18" cy="23.5" r="2.7" fill="#e8a74e" />
      </svg>
      {!iconOnly && (
        <span
          className="font-display font-bold tracking-tight text-[19px] leading-none"
          style={{ color: onDark ? '#f1f4f2' : 'var(--text)' }}
        >
          canopy
        </span>
      )}
    </span>
  );
};
