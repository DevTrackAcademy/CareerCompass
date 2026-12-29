'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { logOut } from '@/src/lib/auth-client';
import { useAuthAction } from '@/src/lib/useAuthAction';
import { BrandMark } from '@/src/components/BrandMark';
import { ThemeToggle } from '@/src/components/ThemeToggle';
import { initialsOf } from '@/src/lib/names';

export const StudentHeader = ({ name, email, showHistoryButton = true, showBackToDashboard = false }) => {
  const router = useRouter();
  const { run, pending, error } = useAuthAction(logOut, '/');
  const [menuOpen, setMenuOpen] = useState(false);
  const dropdownRef = useRef(null);

  useEffect(() => {
    const onDocClick = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    };
    const onKey = (e) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('click', onDocClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('click', onDocClick);
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  return (
    <header className="w-full shrink-0 border-b-2 border-light-outline dark:border-dark-outline bg-light-surface dark:bg-dark-surface relative z-30">
      <div className="max-w-5xl mx-auto px-gutter-md md:px-page-margin py-2.5 flex items-center justify-between gap-gutter-md">
        <BrandMark to="/dashboard" hideSubtitleOnMobile size="sm" />

        <div className="flex items-center gap-gutter-sm md:gap-gutter-md">
          {showBackToDashboard && (
            <button
              type="button"
              onClick={() => router.push('/dashboard')}
              className="dta-press hidden sm:inline-flex items-center gap-gutter-xs px-gutter-md py-2 rounded-full bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface border-2 border-light-outline dark:border-dark-outline dta-shadow-sm transition-transform duration-button-press ease-button-press"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                arrow_back
              </span>
              <span className="font-label text-label-lg">Dashboard</span>
            </button>
          )}

          {showHistoryButton && (
            <button
              type="button"
              onClick={() => router.push('/history')}
              className="dta-press hidden sm:inline-flex items-center gap-gutter-xs px-gutter-md py-2 rounded-full bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface border-2 border-light-outline dark:border-dark-outline dta-shadow-sm transition-transform duration-button-press ease-button-press"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                history
              </span>
              <span className="font-label text-label-lg">Survey History</span>
            </button>
          )}

          <ThemeToggle />

          <div className="relative" ref={dropdownRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-expanded={menuOpen}
              aria-haspopup="true"
              className="dta-press inline-flex items-center gap-gutter-sm pl-1.5 pr-3 py-1.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface border-2 border-light-outline dark:border-dark-outline dta-shadow-sm transition-transform duration-button-press ease-button-press"
            >
              <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-light-milestone dark:bg-dark-milestone text-light-on-milestone dark:text-dark-on-milestone border border-light-outline font-headline text-label-sm">
                {initialsOf(name)}
              </span>
              <span className="hidden sm:inline max-w-40 truncate font-label text-label-lg">{name}</span>
              <span
                className={`material-symbols-outlined text-[18px] transition-transform duration-200 ${
                  menuOpen ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              >
                expand_more
              </span>
            </button>

            {menuOpen && (
              <div
                role="menu"
                className="dta-dropdown-enter absolute right-0 mt-2 w-60 rounded-lg bg-light-surface-container dark:bg-dark-surface-container border-2 border-light-outline dark:border-dark-outline dta-shadow-md p-2 z-40"
              >
                <div className="px-3 py-2 border-b border-light-outline-subtle dark:border-dark-outline-subtle mb-1">
                  <p className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface truncate">
                    {name}
                  </p>
                  <p className="font-mono text-mono-sm text-light-on-surface-muted dark:text-dark-on-surface-muted truncate">
                    {email}
                  </p>
                </div>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    router.push('/profile');
                  }}
                  className="w-full text-left flex items-center gap-gutter-sm px-3 py-2 rounded-sm font-body text-body-sm text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    person
                  </span>
                  <span>Profile</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    router.push('/history');
                  }}
                  className="w-full text-left flex items-center gap-gutter-sm px-3 py-2 rounded-sm font-body text-body-sm text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    history
                  </span>
                  <span>Survey History</span>
                </button>

                <div className="border-t border-light-outline-subtle dark:border-dark-outline-subtle my-1" />

                <button
                  type="button"
                  role="menuitem"
                  disabled={pending}
                  onClick={() => run()}
                  className="w-full text-left flex items-center gap-gutter-sm px-3 py-2 rounded-sm font-label text-label-sm text-light-on-surface dark:text-dark-on-surface hover:bg-light-error dark:hover:bg-dark-error hover:text-light-on-error dark:hover:text-dark-on-error"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    logout
                  </span>
                  <span>{pending ? 'Logging out…' : 'Log out'}</span>
                </button>
                {error.message && (
                  <p role="alert" className="px-3 pb-1 font-body text-[12px] leading-snug">
                    {error.message}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};
