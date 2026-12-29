'use client';

import { useRouter } from 'next/navigation';

/**
 * The official logo, which already holds the name. Its letters are dark, so in the dark theme it stands on a light plate
 * instead of getting other colours. `symbolWhenNarrow` shows only its "C" below 360 pixels, for a header without room.
 */
export const BrandMark = ({
  to = '/',
  subtitle = 'by DevTrack Academy',
  size = 'md',
  hideSubtitleOnMobile = false,
  symbolWhenNarrow = false,
}) => {
  const router = useRouter();

  const logoSize = size === 'sm' ? 'h-9 sm:h-10' : 'h-9 sm:h-11';

  return (
    <button
      type="button"
      onClick={() => router.push(to)}
      className="inline-flex flex-col items-start gap-0.5 min-w-0 text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-outline dark:focus-visible:outline-dark-outline"
    >
      <picture className="contents">
        {symbolWhenNarrow && (
          <source media="(max-width: 359px)" srcSet="/assets/career-compass-symbol.webp" width="144" height="160" />
        )}
        <img
          src="/assets/career-compass-logo.webp"
          alt="Career Compass"
          width="640"
          height="201"
          className={`${logoSize} w-auto max-w-full object-contain object-left select-none dark:px-1.5 dark:py-[3px] dark:rounded-md dark:bg-light-surface`}
          draggable={false}
        />
      </picture>
      {subtitle && (
        <span
          className={`${hideSubtitleOnMobile ? 'hidden sm:block ' : ''}font-mono text-mono-sm text-light-on-surface-muted dark:text-dark-on-surface-muted`}
        >
          {subtitle}
        </span>
      )}
    </button>
  );
};
