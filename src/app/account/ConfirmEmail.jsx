'use client';

import { useState } from 'react';
import { FormError, SubmitButton } from '@/src/components/AuthForm';
import { EmailCodeStep } from '@/src/components/EmailCodeStep';
import { sendCode } from '@/src/lib/auth-client';
import { useAuthAction } from '@/src/lib/useAuthAction';

/** For an account from Google or GitHub whose email address was never confirmed there. */
export function ConfirmEmail({ email }) {
  const [sent, setSent] = useState(false);
  const { run, pending, error } = useAuthAction(async () => {
    const problem = await sendCode({ email });
    if (problem) return problem.message;
    setSent(true);
    return false;
  });
  // The login page sends the person on, now that nothing is missing.
  if (sent) return <EmailCodeStep email={email} destination="/login" onVerified={() => null} />;
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        run();
      }}
    >
      <FormError error={error} />
      <SubmitButton pending={pending} label="Send me a code" pendingLabel="Sending…" />
    </form>
  );
}
