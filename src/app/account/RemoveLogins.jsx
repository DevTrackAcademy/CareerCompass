'use client';

import { FormError, SubmitButton } from '@/src/components/AuthForm';
import { removeLogins } from '@/src/lib/auth-client';
import { useAuthAction } from '@/src/lib/useAuthAction';

const NAMES = { google: 'Google', github: 'GitHub' };

/** Removes the Google or GitHub login from this account. This also logs out, so that the next login uses the password. */
export function RemoveLogins({ providers }) {
  const { run, pending, error } = useAuthAction(removeLogins, '/login');
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        run();
      }}
    >
      <FormError error={error} />
      <SubmitButton pending={pending} label={`Remove ${providers.map((id) => NAMES[id] ?? id).join(' and ')} login`} pendingLabel="Removing…" />
    </form>
  );
}
