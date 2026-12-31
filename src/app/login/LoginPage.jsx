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
import { TrailPanel } from '@/src/components/Hairline';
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
          <div className="flex flex-col gap-gutter-sm">
            <h1 className="dta-headline text-[38px] sm:text-[46px] lg:text-[clamp(2.25rem,6dvh,3.5rem)] text-light-on-surface dark:text-dark-on-surface">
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
                  <Link href="/forgot-password" className="font-label text-label-sm text-light-on-surface-muted dark:text-dark-on-surface-muted underline decoration-1 underline-offset-4 hover:text-light-primary-text dark:hover:text-dark-primary">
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

      <TrailPanel label="Your Discovery Trail" meta="Preview" steps={['Explore', 'Match', 'Build']}>
        <strong className="font-title">Career Compass:</strong> Sign in to take the Career Compass Test, continue where you
        stopped, or see your earlier results.
      </TrailPanel>
    </div>
  );
};
