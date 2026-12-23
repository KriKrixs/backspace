import React, { type JSX } from 'react';

/**
 * The PeerVox mark as an inline icon that takes the text colour, in the
 * 24px box the other navigation icons use. The path is the one in
 * `assets/brand/mark-mono-light.svg` (and `public/icons/logo-mark.svg`); its
 * 144x180 artwork is centred in a square view box so it sits like the square
 * icons beside it. Decorative: the label next to it names the destination.
 */
export function PeerVoxMark(props: { size?: number; className?: string }): JSX.Element {
  const { size = 24, className } = props;
  return (
    <svg
      width={size}
      height={size}
      viewBox="28 28 200 200"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path fillRule="evenodd" d="M56 104A66 66 0 0 1 122 38H134A66 66 0 0 1 134 170H120Q106 170 106 184V193A25 25 0 0 1 56 193ZM89.5 95.5A8.5 8.5 0 0 1 106.5 95.5V112.5A8.5 8.5 0 0 1 89.5 112.5ZM119.5 75.5A8.5 8.5 0 0 1 136.5 75.5V132.5A8.5 8.5 0 0 1 119.5 132.5ZM149.5 89.5A8.5 8.5 0 0 1 166.5 89.5V118.5A8.5 8.5 0 0 1 149.5 118.5Z" />
    </svg>
  );
}
