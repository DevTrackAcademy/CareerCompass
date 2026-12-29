/** DevTrack V2 web app — every screen except the results (mega mission 26). Screens hold no rule about careers or scoring. */
import { useId, useRef, useState } from 'react';
import type { AnswerRequest, AvailabilityView, QuestionView, SessionView } from '../server/contracts.ts';
import { BEFORE_STEPS, BLOCKED_POINTS, IDLE_HOURS, STAGE_COUNT } from './copy.ts';
import { Button, ScreenHeading, Trail } from './ui.tsx';

export function LoadingScreen() {
  return (
    <div className="dt-page dt-loading" role="status">
      <span className="dt-loader" aria-hidden="true" />
      <p>Getting DevTrack ready…</p>
    </div>
  );
}

const DeleteButton = ({ busy, onDelete }: { readonly busy: boolean; readonly onDelete: () => void }) => (
  <Button kind="danger" busy={busy} onClick={onDelete}>
    Delete my answers
  </Button>
);

/** DevTrack could not be opened. `reached`: it answered, but not usefully. `onDelete`: this tab still has a session. */
export function UnreachableScreen({ message, busy = false, reached = false, onRetry, onDelete }: { readonly message: string; readonly busy?: boolean; readonly reached?: boolean; readonly onRetry: () => void; readonly onDelete?: () => void }) {
  return (
    <div className="dt-page">
      <ScreenHeading>{reached ? 'Something isn’t working' : 'We can’t reach DevTrack'}</ScreenHeading>
      <p className="dt-lead" role="status">
        {busy ? 'Trying again…' : message}
      </p>
      <div className="dt-actions">
        <Button onClick={onRetry} busy={busy}>
          Try again
        </Button>
        {onDelete === undefined ? null : <DeleteButton busy={busy} onDelete={onDelete} />}
      </div>
    </div>
  );
}

/** `onDelete`: this tab still has a session, so it would be wrong to say that nothing is stored. */
export function BlockedScreen({ message, busy = false, onDelete }: { readonly message: string; readonly busy?: boolean; readonly onDelete?: () => void }) {
  return (
    <div className="dt-page">
      <ScreenHeading>DevTrack isn’t open yet</ScreenHeading>
      <p className="dt-lead">{message}</p>
      <section className="dt-card">
        <h2>What has to happen first</h2>
        <ul className="dt-list">
          {BLOCKED_POINTS.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      </section>
      {onDelete === undefined ? null : (
        <section className="dt-card">
          <h2>Your earlier answers</h2>
          <p>You started a session before DevTrack closed. Its answers are removed after {IDLE_HOURS} hours without use, or now if you delete them.</p>
          <div className="dt-actions">
            <DeleteButton busy={busy} onDelete={onDelete} />
          </div>
        </section>
      )}
      <p className="dt-small">{onDelete === undefined ? 'There is nothing you need to do, and nothing about you was stored. ' : ''}If you are deciding on a career now, a teacher or careers adviser can help today.</p>
    </div>
  );
}

const SAMPLE_PATHS = [
  ['Designing how products look', 'UI/UX Design'],
  ['Protecting systems and people', 'Cybersecurity'],
  ['Deciding what to build and why', 'Product Management'],
  ['Devices, sensors and gadgets', 'Embedded / IoT'],
] as const;

export function WelcomeScreen({ onNext }: { readonly onNext: () => void }) {
  return (
    <div className="dt-page dt-welcome">
      <div>
        <ScreenHeading>What kind of technology work would you enjoy?</ScreenHeading>
        <p className="dt-lead">Answer short questions about everyday activities and see which of 16 directions are worth a closer look. You don’t need any experience.</p>
        <div className="dt-actions">
          <Button onClick={onNext}>See how it works</Button>
        </div>
      </div>
      <figure className="dt-paths">
        <figcaption>Technology is more than coding. A few of the directions:</figcaption>
        <ul>
          {SAMPLE_PATHS.map(([activity, career]) => (
            <li key={career}>
              <span>{activity}</span>
              <strong>{career}</strong>
            </li>
          ))}
        </ul>
      </figure>
    </div>
  );
}

export function BeforeScreen({ step, consent, busy, onStep, onStart }: { readonly step: number; readonly consent: AvailabilityView['consent']; readonly busy: boolean; readonly onStep: (step: number) => void; readonly onStart: () => void }) {
  const [agreed, setAgreed] = useState(false);
  const [asked, setAsked] = useState(false);
  const box = useRef<HTMLInputElement>(null);
  const errorId = useId();
  const total = BEFORE_STEPS.length + (consent === null ? 0 : 1);
  const content = BEFORE_STEPS[step];
  const last = step === total - 1;
  const next = (): void => {
    if (!last) onStep(step + 1);
    else if (consent !== null && !agreed) {
      setAsked(true);
      box.current?.focus();
    } else onStart();
  };
  return (
    <div className="dt-page">
      <p className="dt-step">
        Before you start: {step + 1} of {total}
      </p>
      {content !== undefined ? (
        <>
          <ScreenHeading>{content.title}</ScreenHeading>
          <p className="dt-lead">{content.lead}</p>
          <dl className="dt-points">
            {content.points.map((p) => (
              <div key={p.heading}>
                <dt>{p.heading}</dt>
                <dd>{p.text}</dd>
              </div>
            ))}
          </dl>
        </>
      ) : consent !== null ? (
        <>
          <ScreenHeading>Your agreement</ScreenHeading>
          <ul className="dt-list">
            {consent.statements.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
          <label className="dt-check">
            <input ref={box} type="checkbox" checked={agreed} aria-invalid={asked && !agreed} aria-describedby={asked && !agreed ? errorId : undefined} onChange={(e) => setAgreed(e.target.checked)} />
            <span>I have read this and I agree to take part.</span>
          </label>
          {asked && !agreed ? (
            <p id={errorId} className="dt-error" role="alert">
              Tick the box if you agree, or go back if you would rather not take part.
            </p>
          ) : null}
        </>
      ) : null}
      <div className="dt-actions">
        <Button onClick={next} busy={busy}>
          {last ? (busy ? 'Starting…' : 'Start the questions') : 'Next'}
        </Button>
        <Button kind="plain" onClick={() => onStep(step - 1)}>
          Back
        </Button>
      </div>
    </div>
  );
}

export function WelcomeBackScreen({ session, onContinue, onDelete }: { readonly session: SessionView; readonly onContinue: () => void; readonly onDelete: () => void }) {
  return (
    <div className="dt-page">
      <ScreenHeading>Welcome back</ScreenHeading>
      <p className="dt-lead">
        {session.answered === 0 ? 'You had just started.' : `You have been through ${session.answered} ${session.answered === 1 ? 'question' : 'questions'}, and your answers are still here.`} You can carry on from where you stopped.
      </p>
      <div className="dt-actions">
        <Button onClick={onContinue}>Carry on</Button>
        <Button kind="danger" onClick={onDelete}>
          Delete my answers
        </Button>
      </div>
      <p className="dt-small">Not you? Someone else may have used this tab. Delete their answers before you start.</p>
    </div>
  );
}

export function StageScreen({ session, onContinue }: { readonly session: SessionView; readonly onContinue: () => void }) {
  const q = session.question!;
  return (
    <div className="dt-page">
      <Trail stage={q.stage} answered={session.answered} />
      <p className="dt-step">{q.stage > STAGE_COUNT ? 'Last few questions' : `Part ${q.stage} of ${STAGE_COUNT}`}</p>
      <ScreenHeading>{q.stageTitle}</ScreenHeading>
      {q.stageIntro === '' ? null : <p className="dt-lead">{q.stageIntro}</p>}
      <div className="dt-actions">
        <Button onClick={onContinue}>Continue</Button>
      </div>
    </div>
  );
}

const NOT_TRIED = 'not-tried-yet';

export function QuestionScreen({ session, busy, onAnswer, onChoice }: { readonly session: SessionView; readonly busy: boolean; readonly onAnswer: (a: AnswerRequest) => void; readonly onChoice?: () => void }) {
  const q: QuestionView = session.question!;
  const [choice, setChoice] = useState<string | null>(null);
  const [asked, setAsked] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const ids = useId();
  const base = { position: q.position, itemId: q.itemId };
  const missing = asked && choice === null;
  const submit = (): void => {
    if (busy) return;
    if (choice === null) {
      setAsked(true);
      form.current?.querySelector('input')?.focus();
    } else onAnswer(choice === NOT_TRIED ? { ...base, status: 'not_tried_yet' } : { ...base, status: 'answered', value: choice });
  };
  const option = (value: string, label: string, extra = '') => (
    <label key={value} className={`dt-option${extra}`}>
      <input type="radio" name="answer" value={value} checked={choice === value} onChange={() => { if (busy) return; setChoice(value); onChoice?.(); }} />
      <span>{label}</span>
    </label>
  );
  return (
    <div className="dt-page dt-question">
      <Trail stage={q.stage} answered={session.answered} />
      <form
        ref={form}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <ScreenHeading quiet>
          <span className="dt-visually-hidden">Question {q.position + 1}: </span>
          {q.text}
        </ScreenHeading>
        {q.draft ? <p className="dt-draft">Draft question, not yet reviewed by experts</p> : null}
        <div role="radiogroup" aria-label="Your answer" aria-describedby={missing ? `${ids}e` : undefined} className="dt-options">
          {q.options.map((o) => option(o.value, o.label))}
          {q.allowNotTriedYet ? option(NOT_TRIED, 'I haven’t tried this yet, so I’m not sure', ' dt-option-apart') : null}
        </div>
        <p id={`${ids}e`} className="dt-error" role="alert">
          {missing ? 'Choose an answer first, or skip this question.' : ''}
        </p>
        <div className="dt-actions">
          <Button type="submit" busy={busy}>
            {busy ? 'Saving…' : 'Next'}
          </Button>
          <Button kind="plain" busy={busy} onClick={() => onAnswer({ ...base, status: 'skipped' })}>
            Skip this question
          </Button>
        </div>
      </form>
      {q.why === '' ? null : (
        <details className="dt-why">
          <summary>Why am I being asked this?</summary>
          <p>{q.why}</p>
        </details>
      )}
    </div>
  );
}

export function DoneScreen({ session, busy, onResult, onDelete }: { readonly session: SessionView; readonly busy: boolean; readonly onResult: () => void; readonly onDelete: () => void }) {
  const early = session.state === 'stopped_early';
  return (
    <div className="dt-page">
      <ScreenHeading>{early ? 'You’ve stopped here' : 'That’s everything'}</ScreenHeading>
      <p className="dt-lead">
        {early
          ? `Your summary will use the ${session.answered} question${session.answered === 1 ? '' : 's'} you saw. Anything you weren’t asked is shown as missing, never as a negative.`
          : `Thank you. You went through ${session.answered} questions, and your summary is ready.`}
      </p>
      <p>Read it as a picture of what you enjoy today. Interests change, and that’s normal.</p>
      <div className="dt-actions">
        <Button onClick={onResult} busy={busy}>
          {busy ? 'One moment…' : 'See my summary'}
        </Button>
        <DeleteButton busy={busy} onDelete={onDelete} />
      </div>
    </div>
  );
}

const ENDED = {
  deleted: ['Your answers are deleted', 'They have been removed from DevTrack and cannot be brought back.'],
  expired: ['This session has ended', 'It was not used for a while, or it was removed. For your privacy, those answers are no longer kept.'],
  changed: ['The questions have changed', `This session started with an earlier version, and mixing the two would not give you a fair summary. Its answers are removed after ${IDLE_HOURS} hours without use, or now if you delete them.`],
} as const;

export function EndedScreen({ reason, busy = false, onAgain, onDelete }: { readonly reason: keyof typeof ENDED; readonly busy?: boolean; readonly onAgain: () => void; readonly onDelete: () => void }) {
  return (
    <div className="dt-page">
      <ScreenHeading>{ENDED[reason][0]}</ScreenHeading>
      <p className="dt-lead">{ENDED[reason][1]}</p>
      <div className="dt-actions">
        <Button onClick={onAgain} busy={busy}>
          Start again
        </Button>
        {reason === 'changed' ? <DeleteButton busy={busy} onDelete={onDelete} /> : null}
      </div>
    </div>
  );
}
