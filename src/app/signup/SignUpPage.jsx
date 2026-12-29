'use client';

import Link from 'next/link';
import { useState } from 'react';
import {
  EmailInput,
  FormError,
  labelClass,
  SocialButtons,
  SubmitButton,
  textLinkClass,
  UnfinishedLogin,
} from '@/src/components/AuthForm';
import { BrandMark } from '@/src/components/BrandMark';
import { CODE_LOGIN, EmailCodeStep } from '@/src/components/EmailCodeStep';
import { ThemeToggle } from '@/src/components/ThemeToggle';
import { logInWith, sendLoginCode } from '@/src/lib/auth-client';
import { useAuthAction } from '@/src/lib/useAuthAction';
import { useUnfinishedLogin } from '@/src/lib/useUnfinishedLogin';

const DESTINATION = '/onboarding';

/** Only the email address is needed here. Neon creates the account with the first code, and the next page asks for the rest. */
export const SignUpPage = () => {
  const unfinished = useUnfinishedLogin();
  // Where the code went.
  const [codeSentTo, setCodeSentTo] = useState(null);
  const { run, pending, error, clearError } = useAuthAction(async ({ provider, email }) => {
    const problem = await (provider ? logInWith(provider) : sendLoginCode({ email }));
    if (problem) return problem.message;
    if (!provider) setCodeSentTo(email.trim());
    return false;
  }, DESTINATION);

  const handleSubmit = (e) => {
    e.preventDefault();
    run({ email: e.currentTarget.elements.email.value });
  };
  const describedBy = error.message ? 'form-error' : undefined;

  return (
    <div className="dta-page-transition min-h-screen lg:h-dvh lg:overflow-hidden grid grid-cols-1 lg:grid-cols-12">
      {/* Left Column: Balanced Single-Screen Signup Form */}
      <main className="lg:col-span-6 lg:min-h-0 lg:overflow-y-auto flex flex-col justify-between px-gutter-md py-5 md:px-gutter-lg lg:px-gutter-xl lg:py-[clamp(12px,2dvh,24px)] bg-light-surface dark:bg-dark-surface">
        <header className="w-full max-w-md mx-auto flex items-center justify-between gap-gutter-md shrink-0">
          <BrandMark to="/" size="sm" />
          <ThemeToggle />
        </header>

        <section className="w-full max-w-md mx-auto my-auto py-3 lg:py-1 flex flex-col gap-3 lg:gap-[clamp(8px,1.4dvh,14px)]">
          <div className="flex flex-col gap-1">
            <h1 className="font-display text-[28px] leading-[1.15] sm:text-[32px] lg:text-[clamp(1.7rem,2.3vw,2.05rem)] text-light-on-surface dark:text-dark-on-surface">
              {codeSentTo ? 'Check your email' : 'Your journey starts here.'}
            </h1>
            {!codeSentTo && (
              <p className="font-body text-body-sm lg:text-[14.5px] lg:leading-snug text-light-on-surface-muted dark:text-dark-on-surface-muted">
                Create a free account to explore career paths and DevTrack roadmaps.
              </p>
            )}
          </div>

          {unfinished && !codeSentTo && !error.message && <UnfinishedLogin />}

          {codeSentTo && (
            <>
              <EmailCodeStep email={codeSentTo} destination={DESTINATION} purpose={CODE_LOGIN} />
              <button type="button" onClick={() => setCodeSentTo(null)} className={`${textLinkClass} self-center`}>
                Use another email
              </button>
            </>
          )}

          <form className={codeSentTo ? 'hidden' : 'flex flex-col gap-2.5 lg:gap-3'} onSubmit={handleSubmit} noValidate>
            <div className="flex flex-col gap-1">
              <label htmlFor="email" className={labelClass}>
                Email Address
              </label>
              <EmailInput onChange={clearError} aria-describedby={describedBy} />
            </div>

            <FormError error={error} />

            <div className="pt-1">
              <SubmitButton pending={pending} label="Send me a code" pendingLabel="Sending…" />
            </div>
          </form>

          {!codeSentTo && <SocialButtons pending={pending} onChoose={(provider) => run({ provider })} />}

          <p className="font-body text-body-sm text-center text-light-on-surface-muted dark:text-dark-on-surface-muted pt-0.5">
            Already have an account?
            <Link href="/login" className={`${textLinkClass} ml-1.5`}>
              Login
            </Link>
          </p>
        </section>

        <footer className="w-full max-w-md mx-auto flex items-center justify-between gap-gutter-sm pt-3 border-t border-light-outline-subtle dark:border-dark-outline-subtle shrink-0">
          <span className="font-mono text-mono-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
            Free forever • No coding needed
          </span>
          <span className="font-mono text-mono-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
            DevTrack Academy
          </span>
        </footer>
      </main>

      {/* Right Column: Scaled & Vertically Centred Journey Illustration */}
      <aside className="lg:col-span-6 border-t-2 lg:border-t-0 lg:border-l-2 border-light-outline dark:border-dark-outline bg-light-surface-container-low dark:bg-dark-surface-container-low p-gutter-md md:p-gutter-lg lg:p-gutter-xl flex flex-col items-center justify-center">
        <div className="w-full max-w-md">
          <div className="bg-light-surface-container dark:bg-dark-surface-container border-2 border-light-outline dark:border-dark-outline rounded-xl p-5 md:p-6 lg:p-7 dta-shadow-lg">
            <div className="flex items-center justify-between gap-gutter-sm mb-3">
              <span
                className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-light-milestone dark:bg-dark-milestone text-light-on-milestone dark:text-dark-on-milestone border-2 border-light-outline dark:border-dark-outline dta-shadow-sm"
                role="status"
              >
                <span className="font-label text-label-sm">Day 1 Launchpad</span>
              </span>
              <span className="font-mono text-mono-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
                STEP 01 OF 03
              </span>
            </div>

            <svg
              className="w-full h-44 lg:h-[clamp(175px,25vh,225px)]"
              viewBox="0 0 420 250"
              fill="none"
              aria-label="Playful geometric illustration of a starting flag branching into three engineering career paths"
            >
              <circle cx="44" cy="40" r="2.5" fill="#C1C4E9" />
              <circle cx="114" cy="40" r="2.5" fill="#C1C4E9" />
              <circle cx="306" cy="40" r="2.5" fill="#C1C4E9" />
              <circle cx="376" cy="40" r="2.5" fill="#C1C4E9" />
              <circle cx="44" cy="210" r="2.5" fill="#C1C4E9" />
              <circle cx="376" cy="210" r="2.5" fill="#C1C4E9" />

              <path
                id="signup-path-1"
                className="dta-path-line"
                d="M92 170 C150 170, 170 62, 260 58"
                stroke="#4EA8FF"
                strokeWidth="3.5"
                strokeLinecap="round"
              />
              <path
                id="signup-path-2"
                className="dta-path-line"
                d="M92 170 C165 170, 190 126, 330 126"
                stroke="#FF6B35"
                strokeWidth="4"
                strokeLinecap="round"
              />
              <path
                id="signup-path-3"
                className="dta-path-line"
                d="M92 170 C165 170, 185 196, 275 196"
                stroke="#6EE7B7"
                strokeWidth="3.5"
                strokeLinecap="round"
              />

              {/* Continuous traveling sparks along the branching career paths */}
              <circle className="dta-motion-el" r="4" fill="#4EA8FF" stroke="#1B1F3B" strokeWidth="1.8">
                <animateMotion dur="3s" repeatCount="indefinite">
                  <mpath href="#signup-path-1" />
                </animateMotion>
              </circle>
              <circle className="dta-motion-el" r="4.5" fill="#FF6B35" stroke="#1B1F3B" strokeWidth="1.8">
                <animateMotion dur="3.4s" begin="0.6s" repeatCount="indefinite">
                  <mpath href="#signup-path-2" />
                </animateMotion>
              </circle>
              <circle className="dta-motion-el" r="4" fill="#6EE7B7" stroke="#1B1F3B" strokeWidth="1.8">
                <animateMotion dur="3.1s" begin="1.2s" repeatCount="indefinite">
                  <mpath href="#signup-path-3" />
                </animateMotion>
              </circle>

              {/* Start Here Flag Node */}
              <g>
                <circle cx="68" cy="170" r="36" className="dta-pulse-ring stroke-[#FFE066]" strokeWidth="2.5" />
                <g className="dta-gentle-bounce">
                  <rect x="36" y="138" width="64" height="64" rx="18" fill="#FFE066" stroke="#1B1F3B" strokeWidth="3" />
                  <line x1="60" y1="186" x2="60" y2="152" stroke="#1B1F3B" strokeWidth="3" strokeLinecap="round" />
                  <polygon
                    className="dta-flag-wave"
                    points="62,153 84,161 62,169"
                    fill="#FF6B35"
                    stroke="#1B1F3B"
                    strokeWidth="2"
                    strokeLinejoin="round"
                  />
                </g>
                <text
                  x="68"
                  y="222"
                  textAnchor="middle"
                  className="fill-light-on-surface dark:fill-dark-on-surface"
                  fontFamily="Space Grotesk, sans-serif"
                  fontWeight="700"
                  fontSize="13"
                >
                  Start Here
                </text>
              </g>

              {/* Gently floating destination shapes */}
              <g className="dta-float">
                <circle cx="274" cy="58" r="22" fill="#4EA8FF" stroke="#1B1F3B" strokeWidth="3" />
                <rect
                  x="266"
                  y="50"
                  width="16"
                  height="16"
                  rx="4"
                  fill="#FFF8F0"
                  stroke="#1B1F3B"
                  strokeWidth="2"
                  className="dta-node-pulse"
                />
              </g>

              <g>
                <circle
                  cx="350"
                  cy="126"
                  r="36"
                  className="dta-pulse-ring dta-loop-delay-2 stroke-[#FF6B35]"
                  strokeWidth="2.2"
                />
                <g className="dta-float-alt dta-loop-delay-1">
                  <rect x="316" y="98" width="68" height="56" rx="16" fill="#FF6B35" stroke="#1B1F3B" strokeWidth="3" />
                  <circle
                    cx="350"
                    cy="126"
                    r="12"
                    fill="#FFF8F0"
                    stroke="#1B1F3B"
                    strokeWidth="2.5"
                    className="dta-node-pulse"
                  />
                </g>
                <text
                  x="350"
                  y="174"
                  textAnchor="middle"
                  className="fill-light-on-surface dark:fill-dark-on-surface"
                  fontFamily="Space Grotesk, sans-serif"
                  fontWeight="700"
                  fontSize="13"
                >
                  Your Path
                </text>
              </g>

              <g className="dta-float dta-loop-delay-2">
                <rect x="266" y="174" width="44" height="44" rx="12" fill="#6EE7B7" stroke="#1B1F3B" strokeWidth="3" />
                <polygon
                  points="288,185 299,205 277,205"
                  fill="#FFF8F0"
                  stroke="#1B1F3B"
                  strokeWidth="2"
                  strokeLinejoin="round"
                  className="dta-node-pulse"
                />
              </g>

              <g className="dta-float-alt">
                <rect
                  x="150"
                  y="64"
                  width="16"
                  height="16"
                  rx="4"
                  fill="#FF5C7A"
                  stroke="#1B1F3B"
                  strokeWidth="2.5"
                  transform="rotate(18 158 72)"
                />
              </g>
              <g className="dta-float dta-loop-delay-1">
                <circle cx="354" cy="50" r="9" fill="#FFE066" stroke="#1B1F3B" strokeWidth="2.5" />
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
                <strong className="font-title">Career Compass:</strong> No prior coding experience needed—just bring your
                curiosity and explore 16 technology career directions at your own pace.
              </p>
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
};
