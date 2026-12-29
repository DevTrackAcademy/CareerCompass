'use client';

import Link from 'next/link';
import { FormError, SubmitButton, textLinkClass } from '@/src/components/AuthForm';
import { AuthPage } from '@/src/components/AuthPage';
import { ConsentNotice, NOT_ACCEPTED } from '@/src/components/ConsentNotice';
import { call } from '@/src/lib/api-client';
import { useAuthAction } from '@/src/lib/useAuthAction';

/** For a student who has not accepted the current notice yet, because it changed after their registration. */
export function ConsentPage({ notice }) {
  const { run, pending, error, clearError } = useAuthAction(async (accepted) => {
    if (!accepted) return NOT_ACCEPTED;
    return (await call('POST', '/consent', { version: notice.version })).error?.message ?? null;
  }, '/survey/intro');

  return (
    <AuthPage wide title="Our consent notice has changed" text="Please read and accept it before you start a new survey. Your finished surveys and results stay available either way.">
      <form
        className="flex flex-col gap-3.5"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          run(e.currentTarget.elements.accepted.checked);
        }}
      >
        <ConsentNotice notice={notice} onChange={clearError} describedBy={error.message ? 'form-error' : undefined} />
        <FormError error={error} />
        <div className="pt-1 flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="w-full sm:max-w-xs">
            <SubmitButton pending={pending} label="Accept and continue" pendingLabel="Saving…" />
          </div>
          <Link href="/dashboard" className={`${textLinkClass} self-center`}>
            Not now
          </Link>
        </div>
      </form>
    </AuthPage>
  );
}
