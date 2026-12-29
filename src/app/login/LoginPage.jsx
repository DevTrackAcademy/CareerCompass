'use client';

import Link from 'next/link';
import { useState } from 'react';
import {
  EmailInput,
  FormError,
  labelClass,
  PasswordInput,
  readCredentials,
  SocialButtons,
  SubmitButton,
  textLinkClass,
  UnfinishedLogin,
} from '@/src/components/AuthForm';
import { BrandMark } from '@/src/components/BrandMark';
import { CODE_LOGIN, EmailCodeStep } from '@/src/components/EmailCodeStep';
import { ThemeToggle } from '@/src/components/ThemeToggle';
import { logIn, logInWith, sendLoginCode } from '@/src/lib/auth-client';
import { useAuthAction } from '@/src/lib/useAuthAction';
import { useUnfinishedLogin } from '@/src/lib/useUnfinishedLogin';

// The server sends each signed-in person on from here to the page for their role.
const DESTINATION = '/login';

/** The one login page. Students get a code by email. Staff and Super Admins switch to the password. */
export const LoginPage = ({ firstMessage, cancelled }) => {
  const unfinished = useUnfinishedLogin({ cancelled, explained: firstMessage !== null });
  // The email and password of someone who still has to confirm the email address. Kept in memory only.
  const [unverified, setUnverified] = useState(null);
  const [withPassword, setWithPassword] = useState(false);
  // Where the login code went.
  const [codeSentTo, setCodeSentTo] = useState(null);
  const { run, pending, error, clearError } = useAuthAction(async ({ provider, ...credentials }) => {
    if (!provider && !withPassword) {
      const refusal = await sendLoginCode(credentials);
      if (refusal) return refusal.message;
      setCodeSentTo(credentials.email.trim());
      return false;
    }
    const problem = await (provider ? logInWith(provider) : logIn(credentials));
    if (problem?.code === 'EMAIL_NOT_VERIFIED') setUnverified(credentials);
    else if (problem) return problem.message;
    return provider || problem ? false : null;
  }, DESTINATION, firstMessage);

  const handleSubmit = (e) => {
    e.preventDefault();
    run(withPassword ? readCredentials(e.currentTarget) : { email: e.currentTarget.elements.email.value });
  };
  const waitsForCode = Boolean(unverified || codeSentTo);
  const describedBy = error.message ? 'form-error' : undefined;

  return (
    <div className="dta-page-transition min-h-screen lg:h-dvh lg:overflow-hidden grid grid-cols-1 lg:grid-cols-12">
      {/* Left Column: Balanced Single-Screen Login Form */}
      <main className="lg:col-span-6 lg:min-h-0 lg:overflow-y-auto flex flex-col justify-between px-gutter-md py-5 md:px-gutter-lg lg:px-gutter-xl lg:py-[clamp(14px,2.4dvh,28px)] bg-light-surface dark:bg-dark-surface">
        <header className="w-full max-w-md mx-auto flex items-center justify-between gap-gutter-md shrink-0">
          <BrandMark to="/" size="sm" />
          <ThemeToggle />
        </header>

        <section className="w-full max-w-md mx-auto my-auto py-4 lg:py-1 flex flex-col gap-3.5 lg:gap-[clamp(12px,1.8dvh,18px)]">
          <div className="flex flex-col gap-1.5">
            <h1 className="font-display text-[28px] leading-[1.15] sm:text-[32px] lg:text-[clamp(1.75rem,2.4vw,2.15rem)] text-light-on-surface dark:text-dark-on-surface">
              {unverified ? 'Confirm your email' : codeSentTo ? 'Check your email' : 'Welcome Back'}
            </h1>
            {!waitsForCode && (
              <p className="font-body text-body-sm lg:text-[15px] lg:leading-snug text-light-on-surface-muted dark:text-dark-on-surface-muted">
                Sign in to explore your career discovery journey.
              </p>
            )}
          </div>

          {unfinished && !waitsForCode && !error.message && <UnfinishedLogin />}

          {unverified && <EmailCodeStep email={unverified.email.trim()} destination={DESTINATION} onVerified={async () => (await logIn(unverified))?.message ?? null} />}

          {codeSentTo && (
            <>
              <EmailCodeStep email={codeSentTo} destination={DESTINATION} purpose={CODE_LOGIN} />
              <button type="button" onClick={() => setCodeSentTo(null)} className={`${textLinkClass} self-center`}>
                Use another email
              </button>
            </>
          )}

          <form className={waitsForCode ? 'hidden' : 'flex flex-col gap-3.5'} onSubmit={handleSubmit} noValidate>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="email" className={labelClass}>
                Email address
              </label>
              <EmailInput onChange={clearError} aria-describedby={describedBy} />
            </div>

            {withPassword && (
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-gutter-sm">
                  <label htmlFor="password" className={labelClass}>
                    Password
                  </label>
                  <Link href="/forgot-password" className="font-label text-label-sm text-light-on-surface-muted dark:text-dark-on-surface-muted underline decoration-2 underline-offset-4 hover:text-light-primary-text dark:hover:text-dark-primary transition-colors duration-150">
                    Forgot Password?
                  </Link>
                </div>
                <PasswordInput
                  onChange={clearError}
                  placeholder="Enter your password"
                  autoComplete="current-password"
                  aria-describedby={describedBy}
                />
              </div>
            )}

            <FormError error={error} />

            <div className="pt-1.5">
              <SubmitButton pending={pending} label={withPassword ? 'Login' : 'Send me a code'} pendingLabel={withPassword ? 'Logging in…' : 'Sending…'} />
            </div>
          </form>

          {!waitsForCode && (
            <>
              {!withPassword && <SocialButtons pending={pending} onChoose={(provider) => run({ provider })} />}
              <button
                type="button"
                disabled={pending}
                onClick={() => {
                  clearError();
                  setWithPassword(!withPassword);
                }}
                className={`${textLinkClass} self-center`}
              >
                {withPassword ? 'Student? Log in with a code' : 'Staff? Log in with your password'}
              </button>
              <p className="font-body text-body-sm text-center text-light-on-surface-muted dark:text-dark-on-surface-muted">
                New to Career Compass?
                <Link href="/signup" className={`${textLinkClass} ml-1.5`}>
                  Create an Account
                </Link>
              </p>
            </>
          )}
        </section>

        <footer className="w-full max-w-md mx-auto flex items-center justify-between gap-gutter-sm pt-3 border-t border-light-outline-subtle dark:border-dark-outline-subtle shrink-0">
          <span className="font-mono text-mono-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
            Free forever • No ads
          </span>
          <span className="font-mono text-mono-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
            DevTrack Academy
          </span>
        </footer>
      </main>

      {/* Right Column: Scaled & Vertically Centred Career Journey Illustration */}
      <aside className="lg:col-span-6 border-t-2 lg:border-t-0 lg:border-l-2 border-light-outline dark:border-dark-outline bg-light-surface-container-low dark:bg-dark-surface-container-low p-gutter-md md:p-gutter-lg lg:p-gutter-xl flex flex-col items-center justify-center">
        <div className="w-full max-w-md">
          <div className="bg-light-surface-container dark:bg-dark-surface-container border-2 border-light-outline dark:border-dark-outline rounded-xl p-5 md:p-6 lg:p-7 dta-shadow-lg">
            <div className="flex items-center justify-between gap-gutter-sm mb-3">
              <span
                className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-light-tertiary dark:bg-dark-tertiary text-light-on-tertiary dark:text-dark-on-tertiary border-2 border-light-outline dark:border-dark-outline dta-shadow-sm"
                role="status"
              >
                <span className="font-label text-label-sm">Your Discovery Trail</span>
              </span>
              <span className="font-mono text-mono-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
                PREVIEW
              </span>
            </div>

            <svg
              className="w-full h-44 lg:h-[clamp(175px,25vh,225px)]"
              viewBox="0 0 420 250"
              fill="none"
              aria-label="Playful geometric career journey illustration showing three connected milestones"
            >
              <circle cx="40" cy="36" r="2.5" fill="#C1C4E9" />
              <circle cx="110" cy="36" r="2.5" fill="#C1C4E9" />
              <circle cx="310" cy="36" r="2.5" fill="#C1C4E9" />
              <circle cx="380" cy="36" r="2.5" fill="#C1C4E9" />
              <circle cx="40" cy="214" r="2.5" fill="#C1C4E9" />
              <circle cx="380" cy="214" r="2.5" fill="#C1C4E9" />

              <path
                id="login-trail-path"
                className="dta-path-line"
                d="M68 184 C130 184, 140 124, 210 124 C280 124, 290 64, 352 64"
                stroke="#FF6B35"
                strokeWidth="4"
                strokeLinecap="round"
              />

              {/* Milestone 1: Explore */}
              <g>
                <g className="dta-float">
                  <rect x="34" y="150" width="68" height="68" rx="16" fill="#6EE7B7" stroke="#1B1F3B" strokeWidth="3" />
                  <circle
                    cx="68"
                    cy="184"
                    r="14"
                    fill="#FFF8F0"
                    stroke="#1B1F3B"
                    strokeWidth="2.5"
                    className="dta-node-pulse"
                  />
                </g>
                <text
                  x="68"
                  y="238"
                  textAnchor="middle"
                  className="fill-light-on-surface dark:fill-dark-on-surface"
                  fontFamily="Space Grotesk, sans-serif"
                  fontWeight="700"
                  fontSize="13"
                >
                  1. Explore
                </text>
              </g>

              {/* Milestone 2: Match */}
              <g>
                <g className="dta-float-alt dta-loop-delay-1">
                  <circle cx="210" cy="124" r="34" fill="#FFE066" stroke="#1B1F3B" strokeWidth="3" />
                  <polygon
                    points="210,104 226,134 194,134"
                    fill="#FFF8F0"
                    stroke="#1B1F3B"
                    strokeWidth="2.5"
                    strokeLinejoin="round"
                  />
                </g>
                <text
                  x="210"
                  y="178"
                  textAnchor="middle"
                  className="fill-light-on-surface dark:fill-dark-on-surface"
                  fontFamily="Space Grotesk, sans-serif"
                  fontWeight="700"
                  fontSize="13"
                >
                  2. Match
                </text>
              </g>

              {/* Milestone 3: Build */}
              <g>
                <circle cx="352" cy="64" r="38" className="dta-pulse-ring stroke-[#FF6B35]" strokeWidth="2.5" />
                <g className="dta-float dta-loop-delay-2">
                  <rect x="318" y="30" width="68" height="68" rx="34" fill="#FF6B35" stroke="#1B1F3B" strokeWidth="3" />
                  <rect
                    x="340"
                    y="52"
                    width="24"
                    height="24"
                    rx="5"
                    fill="#FFF8F0"
                    stroke="#1B1F3B"
                    strokeWidth="2.5"
                    className="dta-node-pulse"
                  />
                </g>
                <text
                  x="352"
                  y="118"
                  textAnchor="middle"
                  className="fill-light-on-surface dark:fill-dark-on-surface"
                  fontFamily="Space Grotesk, sans-serif"
                  fontWeight="700"
                  fontSize="13"
                >
                  3. Build
                </text>
              </g>

              {/* Continuous progress spark traveling along the Discovery Trail */}
              <circle className="dta-motion-el" r="5" fill="#FF6B35" stroke="#1B1F3B" strokeWidth="2">
                <animateMotion dur="4.2s" repeatCount="indefinite">
                  <mpath href="#login-trail-path" />
                </animateMotion>
              </circle>

              {/* Floating accent shapes */}
              <g className="dta-float-alt">
                <rect
                  x="122"
                  y="52"
                  width="18"
                  height="18"
                  rx="4"
                  fill="#4EA8FF"
                  stroke="#1B1F3B"
                  strokeWidth="2.5"
                  transform="rotate(15 131 61)"
                />
              </g>
              <g className="dta-float dta-loop-delay-1">
                <circle cx="302" cy="182" r="10" fill="#FF5C7A" stroke="#1B1F3B" strokeWidth="2.5" />
              </g>
            </svg>

            <div className="mt-3 p-3.5 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container-low border-2 border-light-outline dark:border-dark-outline flex items-start gap-2.5">
              <span
                className="material-symbols-outlined text-[18px] text-light-on-surface dark:text-dark-tertiary shrink-0 mt-0.5"
                aria-hidden="true"
              >
                auto_awesome
              </span>
              <p className="font-body text-[13px] leading-snug text-light-on-surface dark:text-dark-on-surface">
                <strong className="font-title">Career Compass:</strong> Sign in to take the Career Compass Test, continue where you
                stopped, or see your earlier results.
              </p>
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
};
