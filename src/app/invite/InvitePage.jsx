'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Field, FormError, IconInput, PasswordInput, SubmitButton, textLinkClass } from '@/src/components/AuthForm';
import { AuthPage } from '@/src/components/AuthPage';
import { EmailCodeStep } from '@/src/components/EmailCodeStep';
import { call } from '@/src/lib/api-client';
import { register } from '@/src/lib/auth-client';
import { homeOf, ROLE_NAMES } from '@/src/lib/roles';
import { useAuthAction } from '@/src/lib/useAuthAction';

const OTHER_PASSWORD = 'This is not the password of the account with this email. Use "Forgot password?", then open this link again and enter the new password.';

/** Opens an invitation. Its secret is after "#" in the address, which browsers never send to a server. */
export function InvitePage() {
  const [token, setToken] = useState(null);
  const [invitation, setInvitation] = useState(null);
  const [problem, setProblem] = useState(null);
  // The password, once the email needs its code. Kept in memory only.
  const [password, setPassword] = useState(null);

  useEffect(() => {
    const secret = window.location.hash.slice(1);
    let left = false;
    call('POST', '/invitations/open', { token: secret }).then(({ data, error }) => {
      if (left) return;
      if (error) setProblem(error.code === 'INVALID_REQUEST' ? 'This invitation link is not complete. Please copy the whole link.' : error.message);
      else {
        setToken(secret);
        setInvitation(data);
      }
    });
    return () => {
      left = true;
    };
  }, []);

  const destination = invitation ? homeOf(invitation.role) : '/login';
  const accept = async (typed) => (await call('POST', '/invitations/accept', { token, password: typed })).error ?? null;

  const { run, pending, error, clearError } = useAuthAction(async (typed) => {
    if (typed.length < 8) return 'Password must be at least 8 characters long.';
    if (!invitation.hasAccount) {
      const refusal = await register({ name: invitation.name, email: invitation.email, password: typed, token });
      if (refusal) return refusal.message;
      setInvitation({ ...invitation, hasAccount: true });
      setPassword(typed);
      return false;
    }
    const refusal = await accept(typed);
    if (refusal?.code !== 'EMAIL_NOT_VERIFIED') return refusal && (refusal.code === 'WRONG_PASSWORD' ? OTHER_PASSWORD : refusal.message);
    setPassword(typed);
    return false;
  }, destination);

  if (problem) {
    return (
      <AuthPage title="We could not open this invitation" text={problem}>
        <Link href="/login" className={textLinkClass}>
          Go to login
        </Link>
      </AuthPage>
    );
  }
  if (!invitation) return <AuthPage title="Your invitation" text="Opening your invitation…" />;

  const { email, name, role, collegeName, hasAccount } = invitation;
  return (
    <AuthPage title={`Welcome, ${name}`} text={`You are invited as ${ROLE_NAMES[role]}${collegeName ? ` at ${collegeName}` : ' of DevTrack Academy'}.`}>
      {password ? (
        <EmailCodeStep
          email={email}
          destination={destination}
          onVerified={async () => {
            const refusal = await accept(password);
            return refusal && (refusal.code === 'WRONG_PASSWORD' ? OTHER_PASSWORD : refusal.message);
          }}
        />
      ) : (
        <form
          className="flex flex-col gap-3.5"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            run(e.currentTarget.elements.password.value);
          }}
        >
          <Field id="email" label="Email address">
            <IconInput icon="mail" id="email" type="email" autoComplete="username" value={email} readOnly />
          </Field>
          <Field id="password" label={hasAccount ? 'Password of your account' : 'Choose a password'}>
            <PasswordInput
              placeholder={hasAccount ? 'Enter your password' : 'At least 8 characters'}
              autoComplete={hasAccount ? 'current-password' : 'new-password'}
              minLength={8}
              onChange={clearError}
              aria-describedby={error.message ? 'form-error' : undefined}
            />
          </Field>
          <FormError error={error} />
          <SubmitButton pending={pending} label="Accept invitation" pendingLabel="One moment…" />
          {hasAccount && (
            <Link href="/forgot-password" className={`${textLinkClass} self-center`}>
              Forgot password?
            </Link>
          )}
        </form>
      )}
    </AuthPage>
  );
}
