'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { LogoutButton } from '@/src/components/LogoutButton';
import { StudentDetailsForm } from '@/src/components/StudentDetailsForm';
import { StudentHeader } from '@/src/components/StudentHeader';
import { initialsOf } from '@/src/lib/names';
import { useTheme } from '@/src/lib/useTheme';

const COLLEGE_STATUS = { pending: 'Waiting for college approval', approved: 'Confirmed by your college', rejected: 'Not confirmed by your college' };

export const StudentProfilePage = ({ name, email, profile, colleges }) => {
  const router = useRouter();
  const { theme, setTheme } = useTheme();

  return (
    <div className="dta-page-transition min-h-(--dta-screen) flex flex-col">
      <StudentHeader name={name} email={email} showHistoryButton={false} showBackToDashboard />

      <main className="flex-1 max-w-5xl w-full mx-auto px-gutter-md md:px-page-margin py-4 lg:py-[clamp(10px,1.8dvh,22px)] flex flex-col justify-center gap-3.5 lg:gap-3">
        {/* Page Header & Back Link */}
        <section className="shrink-0 flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div className="flex flex-col gap-0.5">
            <button
              type="button"
              onClick={() => router.push('/dashboard')}
              className="self-start inline-flex items-center gap-1 font-label text-label-sm text-light-on-surface-muted dark:text-dark-on-surface-muted hover:text-light-on-surface dark:hover:text-dark-on-surface cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                arrow_back
              </span>
              <span>Back to Dashboard</span>
            </button>
            <h1 className="font-display text-display-md-mobile md:text-[clamp(26px,3.2dvh,34px)] md:leading-[1.1] text-light-on-surface dark:text-dark-on-surface">
              Student Profile
            </h1>
            <p className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted max-w-prose">
              Keep your details up to date and choose how the site looks.
            </p>
          </div>
        </section>

        {/* Two-Column Desktop Workspace (stacked naturally on mobile/tablet) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch">
          {/* Left Column: Identity + Appearance + Session */}
          <div className="lg:col-span-4 flex flex-col gap-3">
            {/* Section 1: Identity Overview Card */}
            <section
              className="bg-light-surface-container dark:bg-dark-surface-container border-2 border-light-outline dark:border-dark-outline rounded-xl p-4 dta-shadow-md flex flex-col gap-3"
              aria-label="Student identity"
            >
              <div className="flex items-center gap-3">
                <div className="relative shrink-0 dta-float">
                  <div className="w-14 h-14 rounded-xl bg-light-milestone dark:bg-dark-milestone text-light-on-milestone dark:text-dark-on-milestone border-2 border-light-outline dark:border-dark-outline dta-shadow-sm flex items-center justify-center transition-transform duration-200 hover:scale-[1.03]">
                    <span className="font-display text-headline-sm">{initialsOf(name)}</span>
                  </div>
                </div>

                <div className="flex flex-col gap-0.5 min-w-0">
                  <h2 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface truncate">
                    {name}
                  </h2>
                  <p className="font-mono text-[12px] text-light-on-surface-muted dark:text-dark-on-surface-muted truncate">
                    {email}
                  </p>
                </div>
              </div>

              <div>
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-light-tertiary dark:bg-dark-tertiary text-light-on-tertiary dark:text-dark-on-tertiary border border-light-outline dark:border-dark-outline font-label text-[12px] break-words">
                  DevTrack Explorer
                </span>
              </div>
              {profile.collegeName && (
                <p className="font-body text-[12.5px] leading-snug text-light-on-surface-muted dark:text-dark-on-surface-muted break-words">
                  <strong className="text-light-on-surface dark:text-dark-on-surface">{profile.collegeName}</strong>
                  <br />
                  {COLLEGE_STATUS[profile.collegeStatus]}
                </p>
              )}
            </section>

            {/* Section 3: Appearance Preferences */}
            <section
              className="bg-light-surface-container dark:bg-dark-surface-container border-2 border-light-outline dark:border-dark-outline rounded-xl p-4 dta-shadow-md flex flex-col gap-2.5"
              aria-label="Appearance preferences"
            >
              <div className="flex flex-col gap-0.5">
                <h2 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                  Appearance
                </h2>
                <p className="font-body text-[12px] text-light-on-surface-muted dark:text-dark-on-surface-muted">
                  Choose your preferred theme.
                </p>
              </div>

              <div className="grid grid-cols-2 max-[374px]:grid-cols-1 lg:grid-cols-1 gap-2">
                <button
                  type="button"
                  onClick={() => setTheme('light')}
                  aria-pressed={theme === 'light'}
                  className={`dta-press flex items-center justify-between gap-2 px-3 py-2 rounded-lg border-2 border-light-outline dark:border-dark-outline dta-shadow-sm transition-colors duration-150 text-left ${
                    theme === 'light'
                      ? 'bg-light-primary-container dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface'
                      : 'bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="inline-flex items-center justify-center w-8 h-8 shrink-0 rounded-md bg-light-milestone text-light-on-milestone border-2 border-light-outline">
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                        light_mode
                      </span>
                    </span>
                    <div className="flex flex-col min-w-0">
                      <span className="font-title text-[14px] leading-tight">Light Mode</span>
                      <span className="font-body text-[11px] text-light-on-surface-muted dark:text-dark-on-surface-muted truncate">
                        Warm cream paper
                      </span>
                    </div>
                  </div>
                  <span
                    className="material-symbols-outlined text-[20px] shrink-0 text-light-on-surface dark:text-dark-on-surface"
                    aria-hidden="true"
                  >
                    {theme === 'light' ? 'radio_button_checked' : 'radio_button_unchecked'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setTheme('dark')}
                  aria-pressed={theme === 'dark'}
                  className={`dta-press flex items-center justify-between gap-2 px-3 py-2 rounded-lg border-2 border-light-outline dark:border-dark-outline dta-shadow-sm transition-colors duration-150 text-left ${
                    theme === 'dark'
                      ? 'bg-light-surface-container-low dark:bg-dark-primary-container text-light-on-surface dark:text-dark-on-surface'
                      : 'bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="inline-flex items-center justify-center w-8 h-8 shrink-0 rounded-md bg-brand-navy text-brand-cream border-2 border-light-outline dark:border-dark-outline">
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                        dark_mode
                      </span>
                    </span>
                    <div className="flex flex-col min-w-0">
                      <span className="font-title text-[14px] leading-tight">Dark Mode</span>
                      <span className="font-body text-[11px] text-light-on-surface-muted dark:text-dark-on-surface-muted truncate">
                        Midnight indigo
                      </span>
                    </div>
                  </div>
                  <span
                    className="material-symbols-outlined text-[20px] shrink-0 text-light-on-surface dark:text-dark-on-surface"
                    aria-hidden="true"
                  >
                    {theme === 'dark' ? 'radio_button_checked' : 'radio_button_unchecked'}
                  </span>
                </button>
              </div>
            </section>

            {/* Section 4: Account Session / Logout */}
            <section
              className="mt-auto bg-light-surface-container dark:bg-dark-surface-container border-2 border-light-outline dark:border-dark-outline rounded-xl p-4 dta-shadow-sm flex items-center justify-between gap-3"
              aria-label="Account session"
            >
              <div className="flex flex-col gap-0.5 min-w-0">
                <h2 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">Session</h2>
                <Link href="/forgot-password" className="font-body text-[12.5px] underline underline-offset-4 text-light-on-surface-muted dark:text-dark-on-surface-muted">
                  Change password
                </Link>
              </div>

              <LogoutButton />
            </section>
          </div>

          {/* Right Column: Personal & Education Details Form */}
          <section
            className="lg:col-span-8 lg:self-start bg-light-surface-container dark:bg-dark-surface-container border-2 border-light-outline dark:border-dark-outline rounded-xl p-4 md:p-5 dta-shadow-md flex flex-col gap-4"
            aria-label="Account details"
          >
            <div className="flex flex-col gap-0.5 pb-3 border-b-2 border-light-outline-subtle dark:border-dark-outline-subtle">
              <h2 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                Personal & Education Details
              </h2>
              <p className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
                Your email address cannot be changed here. If you choose another college, it has to confirm you again.
              </p>
            </div>
            <StudentDetailsForm name={name} email={email} profile={profile} colleges={colleges} destination="/profile" />
          </section>
        </div>
      </main>
    </div>
  );
};
