import React from 'react';

interface MeetingPointLogoProps {
  size?: number;
  iconOnly?: boolean;
  onDark?: boolean;
}

/**
 * Original Meeting Point brand mark: a clean cobalt-rounded frame featuring
 * a meeting-pin / camera-node silhouette where two paths converge into a live call dot.
 */
export const MeetingPointLogo: React.FC<MeetingPointLogoProps> = ({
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
          fill={onDark ? '#244075' : 'var(--accent)'}
        />
        {/* Clean video pin / converging frame */}
        <path
          d="M18 7.5C12.7533 7.5 8.5 11.55 8.5 16.55C8.5 21.85 14.3 26.8 17.22 28.92C17.68 29.26 18.32 29.26 18.78 28.92C21.7 26.8 27.5 21.85 27.5 16.55C27.5 11.55 23.2467 7.5 18 7.5Z"
          fill={onDark ? '#8ab4f8' : '#ffffff'}
          fillOpacity={onDark ? '0.2' : '0.96'}
          stroke={onDark ? '#8ab4f8' : 'none'}
          strokeWidth={onDark ? '1.8' : '0'}
        />
        {/* Inner camera-play node */}
        <circle cx="18" cy="16.4" r="4.1" fill={onDark ? '#e8eaed' : '#1d5fe6'} />
        <circle cx="19.3" cy="15.1" r="1.15" fill={onDark ? '#1d5fe6' : '#8ab4f8'} />
      </svg>
      {!iconOnly && (
        <span
          className="text-[19px] leading-none tracking-[-0.02em]"
          style={{ color: onDark ? '#e8eaed' : 'var(--text-muted)' }}
        >
          <span
            className="font-semibold"
            style={{ color: onDark ? '#e8eaed' : 'var(--text)' }}
          >
            Meeting
          </span>{' '}
          <span className="font-normal">Point</span>
        </span>
      )}
    </span>
  );
};
