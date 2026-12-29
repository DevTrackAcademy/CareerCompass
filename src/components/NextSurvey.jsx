'use client';

import { useRef } from 'react';
import { MAX_REASON_LENGTH, MIN_REASON_LENGTH } from '@/src/lib/cooldown';
import { FormError, labelClass } from './AuthForm';
import { Button, ChangeButton, mutedClass, useChange } from './Console';
import { LocalDate } from './LocalDate';

/** For Super Admins: when this student can take the next survey. `next` comes from the server (findStudents). */
export function NextSurveyLine({ next: { inProgress, waitUntil, remaining, exception } }) {
  if (inProgress) return 'Next survey: one is in progress now.';
  if (!waitUntil) return 'Next survey: can start now.';
  return (
    <>
      Next survey: from <LocalDate iso={waitUntil} format="long" />, <LocalDate iso={waitUntil} format="time" /> ({remaining} left).
      {exception && (
        <>
          {' '}
          One exception is open until then, so one survey can start now. Given on <LocalDate iso={exception.createdAt} format="long" />: “{exception.reason}”
        </>
      )}
    </>
  );
}

/** Gives a waiting student one exception, with a reason, or takes back the one that is open. */
export function ExceptionButton({ userId, name, next: { inProgress, waitUntil, exception } }) {
  const dialog = useRef(null);
  const { change, pending, error } = useChange();
  if (exception) {
    return (
      <ChangeButton method="DELETE" path={`/exceptions/${exception.id}`} color="danger" confirm="Revoke the exception?">
        Revoke exception
      </ChangeButton>
    );
  }
  if (inProgress || !waitUntil) return null;
  const submit = async (e) => {
    e.preventDefault();
    if (await change('POST', `/students/${userId}/exception`, { reason: e.currentTarget.elements.reason.value })) dialog.current?.close();
  };
  return (
    <>
      <Button onClick={() => dialog.current.showModal()}>Allow one survey</Button>
      <dialog
        ref={dialog}
        aria-labelledby={`exception-${userId}`}
        className="m-auto w-[min(32rem,calc(100vw-2rem))] max-h-[85vh] rounded-xl border-2 border-light-outline dark:border-dark-outline bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface p-4 md:p-5 backdrop:bg-black/50"
      >
        <form className="flex flex-col gap-3" onSubmit={submit}>
          <h2 id={`exception-${userId}`} className="font-headline text-title-lg break-words">
            Allow {name} one survey now
          </h2>
          <p className={mutedClass}>It counts for one survey and expires when the waiting time ends. You can revoke it until it is used. Your name and the time are recorded.</p>
          <label className="flex flex-col gap-1">
            <span className={labelClass}>Reason</span>
            <textarea
              name="reason"
              rows={3}
              required
              minLength={MIN_REASON_LENGTH}
              maxLength={MAX_REASON_LENGTH}
              // 16 px on phones: an iPhone zooms into fields with smaller text.
              className="dta-input w-full px-3 py-2 rounded-md bg-light-surface-container dark:bg-dark-surface-container border-2 border-light-outline dark:border-dark-outline font-body text-[16px] sm:text-[14px]"
            />
          </label>
          <p className={mutedClass}>Keep it short and leave out health or family details.</p>
          <FormError error={error} />
          <div className="flex flex-wrap gap-2">
            <Button type="submit" color="main" disabled={pending}>
              {pending ? 'Saving…' : 'Allow one survey'}
            </Button>
            <Button onClick={() => dialog.current.close()}>Cancel</Button>
          </div>
        </form>
      </dialog>
    </>
  );
}
