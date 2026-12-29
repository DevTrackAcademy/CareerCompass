'use client';

import Link from 'next/link';
import { useSyncExternalStore } from 'react';
import { CodeInput, EmailInput, Field, FormError, PasswordInput, SubmitButton, textLinkClass } from '@/src/components/AuthForm';
import { AuthPage } from '@/src/components/AuthPage';
import { logIn, resetPassword } from '@/src/lib/auth-client';
import { readResetEmail } from '@/src/lib/reset-email';
import { useAuthAction } from '@/src/lib/useAuthAction';

const never = () => () => {};

export function ResetPasswordPage() {
  // The server cannot know the email, so the field is filled in once the page runs in the browser.
  const email = useSyncExternalStore(never, readResetEmail, () => '');
  const { run, pending, error, clearError } = useAuthAction(async (values) => {
    const problem = await resetPassword(values);
    if (problem) return problem.message;
    // If this login does not work, the login page simply asks for the new password.
    await logIn(values);
    return null;
  }, '/login');
  const describedBy = error.message ? 'form-error' : undefined;

  return (
    <AuthPage title="Set a new password" text="Enter the 6-digit code from the email and choose a new password. The code works for 5 minutes. You will be logged out on every other device.">
      <form
        className="flex flex-col gap-3"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          const { elements } = e.currentTarget;
          run({ email: elements.email.value, code: elements.code.value, password: elements.password.value });
        }}
      >
        <Field id="email" label="Email address">
          <EmailInput key={email} defaultValue={email} onChange={clearError} aria-describedby={describedBy} />
        </Field>
        <Field id="code" label="Code from the email">
          <CodeInput onChange={clearError} aria-describedby={describedBy} />
        </Field>
        <Field id="password" label="New password">
          <PasswordInput placeholder="At least 8 characters" autoComplete="new-password" minLength={8} onChange={clearError} aria-describedby={describedBy} />
        </Field>
        <FormError error={error} />
        <div className="pt-1">
          <SubmitButton pending={pending} label="Save new password" pendingLabel="Saving…" />
        </div>
      </form>
      <Link href="/forgot-password" className={`${textLinkClass} self-center`}>
        Send a new code
      </Link>
    </AuthPage>
  );
}
