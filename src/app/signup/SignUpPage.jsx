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
import { TrailPanel } from '@/src/components/Hairline';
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
          <div className="flex flex-col gap-gutter-sm">
            <h1 className="dta-headline text-[38px] sm:text-[46px] lg:text-[clamp(2.25rem,6dvh,3.5rem)] text-light-on-surface dark:text-dark-on-surface">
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

      <TrailPanel label="Day 1 Launchpad" meta="Step 01 of 03" steps={['Start Here', 'Discover', 'Your Path']}>
        <strong className="font-title">Career Compass:</strong> No prior coding experience needed—just bring your curiosity
        and explore 16 technology career directions at your own pace.
      </TrailPanel>
    </div>
  );
};
