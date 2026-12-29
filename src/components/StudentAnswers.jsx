'use client';

import { useRef, useState } from 'react';
import { call } from '@/src/lib/api-client';
import { FormError } from './AuthForm';
import { Button, mutedClass } from './Console';
import { TestNote } from './TestBanner';

const NOT_ANSWERED = { skipped: 'Skipped', not_tried_yet: 'Not tried yet' };

/** For Super Admins: one student's single answers. They are loaded only after a clear yes, because the server records it. */
export function StudentAnswers({ attemptId, name, isTest }) {
  const dialog = useRef(null);
  const [answers, setAnswers] = useState(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState({ message: null, count: 0 });
  const load = async () => {
    setPending(true);
    setError((current) => ({ ...current, message: null }));
    const reply = await call('POST', `/answers/${attemptId}`, {});
    setPending(false);
    if (reply.error) setError(({ count }) => ({ message: reply.error.message, count: count + 1 }));
    else if (dialog.current.open) setAnswers(reply.data.answers);
  };
  return (
    <>
      <Button onClick={() => dialog.current.showModal()}>Single answers</Button>
      {/* Closing forgets the answers, so each look is asked for and recorded again. */}
      <dialog
        ref={dialog}
        aria-label={`Single answers of ${name}`}
        onClose={() => setAnswers(null)}
        className="m-auto w-[min(42rem,calc(100vw-2rem))] max-h-[85vh] rounded-xl border-2 border-light-outline dark:border-dark-outline bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface p-4 md:p-5 backdrop:bg-black/50"
      >
        <div className="flex flex-col gap-3">
          <h2 className="font-headline text-title-lg break-words">Single answers of {name}</h2>
          {isTest && <TestNote />}
          {answers ? (
            <ol className="flex flex-col divide-y-2 divide-light-outline-subtle dark:divide-dark-outline-subtle">
              {answers.map(({ position, text, status, answer }) => (
                <li key={position} className="py-2.5 flex flex-col gap-0.5">
                  <p className="font-body text-body-sm break-words">
                    {position + 1}. {text ?? 'This question comes from an older version of the survey, so its text cannot be shown.'}
                  </p>
                  <p className={`${mutedClass} break-words`}>{answer ?? NOT_ANSWERED[status] ?? 'Answered'}</p>
                </li>
              ))}
            </ol>
          ) : (
            <p className={mutedClass}>Students give these answers in confidence. Open them only when you need to. Your name, this student and the time are recorded.</p>
          )}
          <FormError error={error} />
          <div className="flex flex-wrap gap-2">
            {!answers && (
              <Button color="main" disabled={pending} onClick={load}>
                {pending ? 'Opening…' : 'Open the answers'}
              </Button>
            )}
            <Button onClick={() => dialog.current.close()}>Close</Button>
          </div>
        </div>
      </dialog>
    </>
  );
}
