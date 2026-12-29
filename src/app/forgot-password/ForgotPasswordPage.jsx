'use client';

import Link from 'next/link';
import { EmailInput, Field, FormError, SubmitButton, textLinkClass } from '@/src/components/AuthForm';
import { AuthPage } from '@/src/components/AuthPage';
import { requestReset } from '@/src/lib/auth-client';
import { rememberResetEmail } from '@/src/lib/reset-email';
import { useAuthAction } from '@/src/lib/useAuthAction';

export function ForgotPasswordPage() {
  const { run, pending, error, clearError } = useAuthAction(async (email) => {
    const problem = await requestReset({ email });
    if (problem) return problem.message;
    rememberResetEmail(email.trim());
    return null;
  }, '/reset-password');

  return (
    <AuthPage title="Forgot your password?" text="Enter your email address. If it has an account, we send a code to set a new password.">
      <form
        className="flex flex-col gap-3.5"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          run(e.currentTarget.elements.email.value);
        }}
      >
        <Field id="email" label="Email address">
          <EmailInput onChange={clearError} aria-describedby={error.message ? 'form-error' : undefined} />
        </Field>
        <FormError error={error} />
        <SubmitButton pending={pending} label="Send code" pendingLabel="Sending…" />
      </form>
      <Link href="/login" className={`${textLinkClass} self-center`}>
        Back to login
      </Link>
    </AuthPage>
  );
}
