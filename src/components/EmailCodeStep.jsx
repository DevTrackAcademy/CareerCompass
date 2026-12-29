'use client';

import { useEffect, useState } from 'react';
import { CodeInput, Field, FormError, Notice, SubmitButton, textLinkClass } from '@/src/components/AuthForm';
import { sendCode, verifyEmail } from '@/src/lib/auth-client';
import { useAuthAction } from '@/src/lib/useAuthAction';

const WAIT_SECONDS = 30;

/** Confirms an email address with the code that Neon Auth sent. `onVerified` returns what useAuthAction expects. */
export function EmailCodeStep({ email, onVerified, destination }) {
  const { run, pending, error, clearError } = useAuthAction(async (code) => {
    const problem = await verifyEmail({ email, code });
    return problem ? problem.message : onVerified();
  }, destination);
  const [wait, setWait] = useState(WAIT_SECONDS);
  const [notice, setNotice] = useState(null);

  useEffect(() => {
    if (wait === 0) return undefined;
    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  const sendAgain = async () => {
    clearError();
    setWait(WAIT_SECONDS);
    const problem = await sendCode({ email });
    setNotice(problem ? problem.message : 'We sent a new code. Only the newest one works.');
  };

  return (
    <form
      className="flex flex-col gap-3"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        setNotice(null);
        run(e.currentTarget.elements.code.value);
      }}
    >
      <p className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted break-words">
        We sent a 6-digit code to <strong className="text-light-on-surface dark:text-dark-on-surface">{email}</strong>. It works for 5 minutes. Please also look in your spam folder.
      </p>
      <Field id="code" label="Code from the email">
        <CodeInput autoFocus onChange={clearError} aria-describedby={error.message ? 'form-error' : undefined} />
      </Field>
      <FormError error={error} />
      {notice && <Notice>{notice}</Notice>}
      <div className="pt-1">
        <SubmitButton pending={pending} label="Confirm email" pendingLabel="Checking…" />
      </div>
      <button type="button" disabled={wait > 0 || pending} onClick={sendAgain} className={`${textLinkClass} self-center`}>
        {wait > 0 ? `Send a new code in ${wait} s` : 'Send a new code'}
      </button>
    </form>
  );
}
