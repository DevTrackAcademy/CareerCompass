'use client';

import { useTheme } from '@/src/lib/useTheme';

export const ThemeToggle = ({ className = '' }) => {
  const { theme, setTheme } = useTheme();

  return (
    <button
      type="button"
      onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
      className={`dta-press inline-flex items-center justify-center w-10 h-10 bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface border border-light-outline dark:border-dark-outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-outline ${className}`}
      aria-label="Toggle light and dark mode"
      title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
    >
      <span
        className="material-symbols-outlined text-[20px]"
        aria-hidden="true"
      >
        {theme === 'dark' ? 'light_mode' : 'dark_mode'}
      </span>
    </button>
  );
};
