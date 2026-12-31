'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BrandMark } from '@/src/components/BrandMark';
import { Progress, Working } from '@/src/components/Hairline';
import { SurveyProblem } from '@/src/components/SurveyProblem';
import { ThemeToggle } from '@/src/components/ThemeToggle';
import { changeAnswer, finishSurvey, readAnswers, readEarlier, readSurvey, sendAnswer } from '@/src/lib/assessment-client';

const STAGES = 5;
/** The survey itself cannot go on. Every other error leaves the question on screen, to be sent again. */
const ENDING = ['SESSION_NOT_FOUND', 'SESSION_EXPIRED', 'VERSION_CHANGED'];
/** The server is ahead of this page, for example because of a second tab: load where it is now. */
const BEHIND = {
  ANSWER_CONFLICT:
    'Your first answer to that question was already saved, so your later choice was not used. You can carry on from here.',
  OUT_OF_ORDER: 'This test has moved on since you opened this page. You can carry on from here.',
  ANSWER_LOCKED: 'You completed that stage in the meantime, so its answers can no longer be changed. You can carry on from here.',
  SESSION_FINISHED: '',
};

/**
 * The newest state that this tab has received. The browser's Back button can bring back this page as it was first loaded,
 * several answers ago. Every saved answer moves the expiry date, also one that is changed.
 */
let newest = null;
const newer = (attemptId, session) => (newest?.attemptId === attemptId && newest.session.expiresAt > session.expiresAt ? newest.session : session);

/** For this long after a question appears, the second click of a double click would hit the new question. */
const DOUBLE_CLICK_MS = 400;
const asState = ({ data, error }) => ({ data: data && { session: data }, error });
const isSame = (one, other) => one.status === other.status && (one.value ?? null) === (other.value ?? null);

const LOOKING_BACK = {
  answered: 'Already answered. Keep your answer, or choose another one.',
  skipped: 'You skipped this question. You can still answer it.',
  not_tried_yet: 'You marked this as Not Tried Yet. Keep it, or choose an answer.',
};

function getRatingGridClass(count) {
  if (count <= 2) return 'sm:grid-cols-2';
  if (count === 3) return 'sm:grid-cols-3';
  if (count === 4) return 'sm:grid-cols-4';
  if (count === 5) return 'sm:grid-cols-5';
  if (count === 6) return 'sm:grid-cols-6';
  return 'sm:grid-cols-3 md:grid-cols-4';
}

function getStatusBadgeMeta(status) {
  if (status === 'skipped') {
    return {
      label: 'Skipped',
      classes:
        'bg-light-surface-container-low dark:bg-dark-surface-container-high text-light-on-surface-muted dark:text-dark-on-surface-muted border-light-outline-subtle dark:border-dark-outline-subtle',
    };
  }
  if (status === 'not_tried_yet') {
    return {
      label: 'Not Tried Yet',
      classes:
        'bg-light-milestone dark:bg-dark-milestone text-light-on-milestone dark:text-dark-on-milestone border-light-outline dark:border-dark-outline',
    };
  }
  return {
    label: 'Answered',
    classes:
      'bg-light-secondary dark:bg-dark-secondary text-light-on-secondary dark:text-dark-on-secondary border-light-outline dark:border-dark-outline',
  };
}

/** What a changed answer costs, before anything is saved. */
function Removal({ removal: { change, removes }, question, onKeep, onRemove, focusRingClass }) {
  const isSkip = change.status === 'skipped';
  const later = removes.filter(({ position }) => position !== question.position);
  const isOne = later.length === 1;
  const muted = 'font-body text-body-md text-light-on-surface-muted dark:text-dark-on-surface-muted';
  return (
    <div className="flex flex-col gap-gutter-md">
      <h2 id="removal-title" className="font-headline text-headline-md">
        {isSkip ? 'Skip this question?' : 'Change this answer?'}
      </h2>
      {removes.length > later.length && <p className={muted}>You have already answered it. If you skip it now, that answer is removed.</p>}
      {later.length > 0 && (
        <>
          <p className={muted}>
            The next questions depend on this answer. With {isSkip ? 'the question skipped' : 'your new answer'}, {isOne ? 'this later answer no longer fits and is' : `these ${later.length} later answers no longer fit and are`} removed:
          </p>
          <ul className="flex flex-col gap-1.5 font-body text-body-sm">
            {later.map(({ position, text }) => (
              <li key={position} className="flex items-start gap-2 min-w-0">
                <span className="font-mono text-mono-sm shrink-0 tabular-nums">#{position + 1}</span>
                <span className="min-w-0 break-words">{text}</span>
              </li>
            ))}
          </ul>
          <p className={muted}>You may get other questions instead. All your other answers stay.</p>
        </>
      )}
      <div className="flex flex-wrap justify-end gap-gutter-sm">
        <button
          type="button"
          onClick={onKeep}
          className={`dta-press px-gutter-md py-2.5 bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline font-label text-label-lg ${focusRingClass}`}
        >
          Keep my answer
        </button>
        <button
          type="button"
          onClick={onRemove}
          className={`dta-press px-gutter-md py-2.5 bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border border-light-outline dark:border-dark-outline font-label text-label-lg ${focusRingClass}`}
        >
          {isSkip ? 'Skip and remove' : 'Change and continue'}
        </button>
      </div>
    </div>
  );
}

export const TypeformQuestionnairePage = ({ attemptId, initialSession, cooldownDays }) => {
  const router = useRouter();
  const [session, setSession] = useState(() => newer(attemptId, initialSession));
  // A question from before, with its saved answer, while the student looks back. Without one the open question is shown.
  const [earlier, setEarlier] = useState(null);
  // The choice on screen. Choosing saves it at once; it is still unsaved while the server works, or after an error.
  const [draft, setDraft] = useState(null);
  // What the page is waiting for: 'answer', 'next', 'skip', 'previous' or 'finish'.
  const [busy, setBusy] = useState(null);
  const [cameBack, setCameBack] = useState(false);
  // A change that would remove answers, until the student agrees or not: { change, kind, removes }.
  const [removal, setRemoval] = useState(null);
  const [message, setMessage] = useState('');
  const [ending, setEnding] = useState(null);
  const [isReviewOpen, setIsReviewOpen] = useState(false);
  const [review, setReview] = useState({ answers: [], text: '' });

  const submittingRef = useRef(false);
  const shownAtRef = useRef(-Infinity);
  const removalRef = useRef(null);
  const reviewTriggerRef = useRef(null);
  const drawerCloseRef = useRef(null);
  const finishRef = useRef(null);
  const headingRef = useRef(null);
  const shownItemRef = useRef(null);

  const { answered, maxQuestions } = session;
  const question = earlier?.question ?? session.question;
  const isSubmitting = busy !== null;
  const isLocked = earlier?.canChange === false;

  // Manage focus when opening/closing the read-only Review Answers drawer
  useEffect(() => {
    if (isReviewOpen) {
      window.setTimeout(() => drawerCloseRef.current?.focus(), 0);
    }
  }, [isReviewOpen]);

  // The pressed option is gone when the next question appears, so the focus moves to the new question.
  useEffect(() => {
    if (shownItemRef.current !== null && shownItemRef.current !== question.itemId) headingRef.current?.focus();
    shownItemRef.current = question.itemId;
  }, [question.itemId]);

  const show = useCallback((session, earlier = null) => {
    setSession(session);
    setEarlier(earlier);
    setDraft(earlier?.answer ?? null);
    shownAtRef.current = performance.now();
  }, []);

  /** Sends one request at a time and shows the state that the server returns. */
  const run = useCallback(
    async (kind, request) => {
      if (submittingRef.current) return;
      submittingRef.current = true;
      setBusy(kind);
      setMessage('');

      let { data, error } = await request();
      let notice = '';
      if (error && error.code in BEHIND) {
        notice = BEHIND[error.code];
        ({ data, error } = asState(await readSurvey(attemptId)));
      }
      if (data?.session?.state === 'in_progress') newest = { attemptId, session: data.session };
      // In both cases the buttons stay locked while the next page opens.
      if (data?.completedStage) {
        router.replace(`/survey/${attemptId}/insights/${data.completedStage}`);
        return;
      }
      if (data?.session && data.session.state !== 'in_progress') {
        router.replace(`/survey/${attemptId}/loading`);
        return;
      }
      if (data?.session) {
        setCameBack(kind === 'previous');
        show(data.session, data.earlier);
        setMessage(notice);
      } else if (data) {
        setRemoval({ change: data.change, kind, removes: data.removes });
      } else if (ENDING.includes(error.code)) {
        setEnding(error);
      } else {
        setMessage(error.message);
      }
      submittingRef.current = false;
      setBusy(null);
    },
    [attemptId, router, show],
  );

  /** Saves the answer to the question on screen. `agreed` is how many answers the student has agreed to lose. */
  const save = useCallback(
    (kind, answer, agreed = 0) => {
      const change = { position: question.position, itemId: question.itemId, ...answer };
      return run(kind, async () => {
        if (!earlier) return sendAnswer(attemptId, change);
        const { data, error } = await changeAnswer(attemptId, { ...change, removes: agreed });
        return { data: data && { ...data, change: answer }, error };
      });
    },
    [attemptId, earlier, question, run],
  );

  const backToOpenQuestion = useCallback(() => {
    if (submittingRef.current) return;
    setCameBack(false);
    setMessage('');
    show(session);
  }, [session, show]);

  /** From a question of before to the one after it, without a change. */
  const goOn = useCallback(() => {
    const next = question.position + 1;
    if (next >= session.answered) backToOpenQuestion();
    else run('next', () => readEarlier(attemptId, next));
  }, [attemptId, backToOpenQuestion, question, run, session]);

  const isDoubleClick = () => performance.now() - shownAtRef.current < DOUBLE_CLICK_MS;

  /** A choice is saved at once, and the next question follows. The saved answer of an earlier question only goes on. */
  const choose = useCallback(
    (status, value) => {
      if (submittingRef.current || isLocked || isDoubleClick()) return;
      const answer = { status, ...(value !== undefined && { value }) };
      if (earlier && isSame(answer, earlier.answer)) {
        goOn();
        return;
      }
      setDraft(answer);
      save('answer', answer);
    },
    [earlier, goOn, isLocked, save],
  );

  const handleSkip = () => {
    if (submittingRef.current || isDoubleClick()) return;
    if (earlier?.answer.status === 'skipped') goOn();
    else save('skip', { status: 'skipped' });
  };

  const handlePrevious = () => {
    if (submittingRef.current || isDoubleClick()) return;
    run('previous', () => readEarlier(attemptId, question.position - 1));
  };

  const handleFinish = () => {
    finishRef.current?.close();
    run('finish', async () => asState(await finishSurvey(attemptId)));
  };

  // The dialog that asks before answers are removed. Closing it in any other way, as with Escape, keeps them.
  useEffect(() => {
    if (removal) removalRef.current?.showModal();
    else removalRef.current?.close();
  }, [removal]);
  const handleKeepAnswers = () => {
    setRemoval(null);
    setDraft(earlier.answer);
  };
  const handleRemoveAnswers = () => {
    const { change, kind, removes } = removal;
    setRemoval(null);
    save(kind, change, removes.length);
  };

  const handleOpenReview = async () => {
    setIsReviewOpen(true);
    setReview({ answers: [], text: 'Loading your answers...' });
    const { data, error } = await readAnswers(attemptId);
    setReview(data ? { answers: data.answers, text: '' } : { answers: [], text: error.message });
  };

  const handleCloseReview = useCallback(() => {
    setIsReviewOpen(false);
    window.setTimeout(() => reviewTriggerRef.current?.focus(), 0);
  }, []);

  // Keyboard shortcuts: 1–9 choose an option, Escape closes review
  useEffect(() => {
    const onKeyDown = (e) => {
      if (finishRef.current?.open || removalRef.current?.open) return;
      if (isReviewOpen) {
        if (e.key === 'Escape') {
          e.preventDefault();
          handleCloseReview();
        }
        return;
      }

      if (!question || e.metaKey || e.ctrlKey || e.altKey) return;
      // A key that is held down must not answer the next question too.
      if (e.repeat) {
        if (e.key === 'Enter') e.preventDefault();
        return;
      }

      if (/^[1-9]$/.test(e.key)) {
        const option = question.options[Number(e.key) - 1];
        if (option) {
          e.preventDefault();
          choose('answered', option.value);
        }
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [choose, handleCloseReview, isReviewOpen, question]);

  if (ending) return <SurveyProblem error={ending} />;

  const isFirst = question.position === 0;
  const isChanged = earlier !== null && draft !== null && !isSame(draft, earlier.answer);
  // The question that is still open, also while the student looks at one from before.
  const open = session.question;
  const endsAtClosing = open.stage > STAGES;
  // Stage 6 holds the engine's closing questions, after the last stage.
  const isClosing = question.stage > STAGES;
  const stageLabel = isClosing ? 'Last questions' : `Stage ${question.stage} of ${STAGES}`;
  const isExperience = question.kind === 'experience';
  const selectedValue = draft?.status === 'answered' ? draft.value : null;
  // The engine may finish before the maximum, so the bar never claims to be full.
  const progressPct = Math.min(96, Math.round((answered / maxQuestions) * 100));

  const focusRingClass =
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary focus-visible:ring-offset-2 focus-visible:ring-offset-light-surface dark:focus-visible:ring-offset-dark-surface';

  const neutralBannerText =
    draft?.status === 'not_tried_yet' ? 'Marked as Not Tried Yet — treated neutrally, never as a negative answer.' : null;
  const lookingBackText =
    earlier &&
    (isLocked
      ? `You have completed stage ${question.stage}, and its insight rests on this answer. You can read it here, but not change it.`
      : isChanged
        ? 'Your new answer is not saved yet. Choose it again to save it.'
        : LOOKING_BACK[earlier.answer.status]);

  return (
    <div className="dta-page-transition min-h-(--dta-screen) lg:h-(--dta-screen) lg:overflow-hidden flex flex-col justify-between bg-light-surface dark:bg-dark-surface">
      {/* Minimal Edge-to-Edge Progress Bar + Top Header */}
      <header className="w-full shrink-0">
        <Progress value={progressPct} label="Assessment progress" />

        <div className="max-w-5xl mx-auto px-gutter-md md:px-page-margin py-2 lg:py-2.5 flex items-center justify-between gap-gutter-sm sm:gap-gutter-md">
          <div className="flex items-center gap-gutter-sm sm:gap-gutter-md min-w-0">
            <div className="md:shrink-0">
              <BrandMark to="/dashboard" hideSubtitleOnMobile size="sm" />
            </div>
            <span className="hidden md:block min-w-0 truncate px-3 py-1 bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline font-mono text-mono-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
              {stageLabel} · {question.stageTitle}
            </span>
          </div>

          <div className="flex items-center gap-gutter-sm shrink-0">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => finishRef.current?.showModal()}
              className={`dta-press inline-flex items-center justify-center gap-gutter-xs px-2.5 sm:px-gutter-md py-2 bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface border border-light-outline dark:border-dark-outline whitespace-nowrap disabled:cursor-not-allowed ${focusRingClass}`}
            >
              {busy === 'finish' ? (
                <Working />
              ) : (
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  flag
                </span>
              )}
              <span className="font-label text-label-lg max-sm:sr-only">{busy === 'finish' ? 'Finishing...' : 'Finish Now'}</span>
            </button>
            <button
              type="button"
              onClick={() => router.push('/dashboard')}
              className={`dta-press inline-flex items-center justify-center gap-gutter-xs px-2.5 sm:px-gutter-md py-2 bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface border border-light-outline dark:border-dark-outline whitespace-nowrap ${focusRingClass}`}
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                logout
              </span>
              <span className="font-label text-label-lg">
                <span className="max-[374px]:sr-only">Exit Test</span>
              </span>
            </button>

            <ThemeToggle />
          </div>
        </div>
      </header>

      {/* Single-Viewport Typeform Stage (scrollable gracefully for longer text / smaller screens) */}
      <main
        aria-busy={isSubmitting}
        className={`flex-1 lg:min-h-0 flex items-center justify-center px-gutter-md md:px-page-margin py-3 lg:py-3 overflow-y-auto ${isSubmitting ? 'opacity-60' : ''}`}
      >
        <span role="status" className="sr-only">
          {isSubmitting ? 'Please wait' : ''}
        </span>
        <div
          key={question.itemId}
          className={`${cameBack ? 'dta-rule-back' : 'dta-rule'} w-full max-w-2xl flex flex-col gap-gutter-md lg:gap-4 my-auto`}
          aria-live="polite"
        >
          {/* Question Header */}
          <div className="flex flex-col gap-gutter-xs md:gap-gutter-sm">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border border-light-outline dark:border-dark-outline font-mono text-label-sm tabular-nums">
                {isClosing ? 'Last questions' : `Stage ${question.stage}/${STAGES}`}
              </span>
              <span className="px-2.5 py-0.5 bg-light-tertiary dark:bg-dark-tertiary text-light-on-tertiary dark:text-dark-on-tertiary border border-light-outline dark:border-dark-outline font-label text-label-sm">
                {question.draft ? 'Draft question' : isExperience ? 'Experience' : 'Rating'}
              </span>
              <span className="font-mono text-mono-sm text-light-on-surface-muted dark:text-dark-on-surface-muted tabular-nums">
                Question {question.position + 1} of up to {maxQuestions}
              </span>
              {question.stage > 1 && (
                <Link
                  href={`/survey/${attemptId}/insights`}
                  prefetch={false}
                  className={`inline-flex items-center gap-1 font-label text-label-sm underline decoration-1 underline-offset-2 text-light-on-surface dark:text-dark-on-surface ${focusRingClass}`}
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    lightbulb
                  </span>
                  Stage insights
                </Link>
              )}
            </div>

            <h1 ref={headingRef} tabIndex={-1} className="outline-none font-display text-display-md-mobile md:text-[32px] md:leading-[1.18] text-light-on-surface dark:text-dark-on-surface text-balance break-words">
              {question.text}
            </h1>

            {question.why && (
              <p className="font-body text-body-md md:text-body-lg text-light-on-surface-muted dark:text-dark-on-surface-muted text-pretty break-words">
                {question.why}
              </p>
            )}
          </div>

          {/* Dynamic Answer Controls */}
          <div className="flex flex-col gap-2.5 md:gap-gutter-sm">
            {earlier && (
              <div
                role="note"
                className="flex flex-wrap items-center justify-between gap-x-gutter-md gap-y-1 px-3 py-2 border border-light-outline-subtle dark:border-dark-outline-subtle bg-light-surface-container-low dark:bg-dark-surface-container-low font-body text-body-sm text-light-on-surface dark:text-dark-on-surface"
              >
                <span className="min-w-0 flex-1 basis-56">{lookingBackText}</span>
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={backToOpenQuestion}
                  className={`min-h-6 font-label text-label-sm underline decoration-1 underline-offset-2 cursor-pointer disabled:cursor-not-allowed ${focusRingClass}`}
                >
                  Go to question {open.position + 1}
                </button>
              </div>
            )}
            {isExperience ? (
              <div className="flex flex-col gap-2.5" role="group" aria-label={question.text}>
                {question.options.map((opt, idx) => {
                  const isSelected = selectedValue === opt.value;

                  return (
                    <button
                      key={opt.value}
                      type="button"
                      data-dta-choice="true"
                      aria-pressed={isSelected}
                      disabled={isSubmitting || isLocked}
                      onClick={() => choose('answered', opt.value)}
                      className={`dta-press text-left w-full h-auto flex items-start sm:items-center gap-gutter-sm sm:gap-gutter-md px-gutter-md py-2.5 lg:py-2.5 border ${isLocked ? `cursor-not-allowed ${isSelected ? '' : 'opacity-60'}` : ''} ${focusRingClass} ${
                        isSelected
                          ? 'bg-light-primary-container dark:bg-dark-primary-container border-light-primary dark:border-dark-primary'
                          : 'bg-light-surface-container dark:bg-dark-surface-container border-light-outline dark:border-dark-outline hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high'
                      }`}
                    >
                      <span
                        className={`inline-flex items-center justify-center w-8 h-8 shrink-0 border font-mono text-mono-md tabular-nums ${
                          isSelected
                            ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border-light-outline dark:border-dark-outline'
                            : 'bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface border-light-outline dark:border-dark-outline'
                        }`}
                      >
                        {idx + 1}
                      </span>
                      <span className="flex-1 min-w-0 flex flex-col gap-0.5">
                        <span className="font-title text-title-md leading-snug text-light-on-surface dark:text-dark-on-surface break-words">
                          {opt.label}
                        </span>
                      </span>
                      <span
                        className={`material-symbols-outlined text-[22px] shrink-0 ${
                          isSelected
                            ? 'text-light-primary dark:text-dark-primary'
                            : 'text-light-on-surface-muted dark:text-dark-on-surface-muted'
                        }`}
                        aria-hidden="true"
                      >
                        {isSelected ? 'check_circle' : 'radio_button_unchecked'}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div
                className={`grid grid-cols-1 gap-2 sm:gap-2.5 ${getRatingGridClass(question.options.length)}`}
                role="group"
                aria-label="Rating scale"
              >
                {question.options.map((opt, idx) => {
                  const isSelected = selectedValue === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      data-dta-choice="true"
                      aria-pressed={isSelected}
                      disabled={isSubmitting || isLocked}
                      onClick={() => choose('answered', opt.value)}
                      className={`dta-press flex sm:flex-col items-center sm:justify-center gap-3 sm:gap-1.5 py-3 sm:py-3.5 px-3.5 sm:px-2 border ${isLocked ? `cursor-not-allowed ${isSelected ? '' : 'opacity-60'}` : ''} ${focusRingClass} ${
                        isSelected
                          ? 'bg-light-primary-container dark:bg-dark-primary-container border-light-primary dark:border-dark-primary text-light-on-surface dark:text-dark-on-surface'
                          : 'bg-light-surface-container dark:bg-dark-surface-container border-light-outline dark:border-dark-outline text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high'
                      }`}
                    >
                      <span
                        className={`inline-flex items-center justify-center w-9 h-9 border border-light-outline dark:border-dark-outline font-display text-title-lg tabular-nums shrink-0 ${
                          isSelected
                            ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                            : 'bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface'
                        }`}
                      >
                        {idx + 1}
                      </span>
                      <span className="flex-1 sm:flex-initial text-left sm:text-center font-label text-[12px] leading-tight break-words text-light-on-surface dark:text-dark-on-surface">
                        {opt.label}
                      </span>
                      <span
                        className={`material-symbols-outlined text-[18px] shrink-0 sm:mt-0.5 ${
                          isSelected
                            ? 'text-light-primary dark:text-dark-primary'
                            : 'text-light-on-surface-muted/60 dark:text-dark-on-surface-muted/60'
                        }`}
                        aria-hidden="true"
                      >
                        {isSelected ? 'check_circle' : 'radio_button_unchecked'}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Separate neutral actions: Not Tried Yet (when permitted) and Skip Question. Both go on at once */}
            <div className={`flex flex-col gap-2 pt-1.5 ${isLocked ? 'hidden' : ''}`}>
              <div className="flex flex-wrap items-center gap-2.5">
                {question.allowNotTriedYet && (
                  <button
                    type="button"
                    data-dta-choice="true"
                    aria-pressed={draft?.status === 'not_tried_yet'}
                    disabled={isSubmitting}
                    onClick={() => choose('not_tried_yet')}
                    className={`dta-press inline-flex items-center gap-1.5 px-3.5 py-2 border font-label text-label-sm ${focusRingClass} ${
                      draft?.status === 'not_tried_yet'
                        ? 'bg-light-milestone dark:bg-dark-milestone text-light-on-milestone dark:text-dark-on-milestone border-light-outline dark:border-dark-outline'
                        : 'bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface border-light-outline dark:border-dark-outline hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high'
                    }`}
                  >
                    <span
                      className="material-symbols-outlined text-[16px]"
                      aria-hidden="true"
                    >
                      {draft?.status === 'not_tried_yet' ? 'check_circle' : 'explore_off'}
                    </span>
                    <span>Not Tried Yet</span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={handleSkip}
                  className={`dta-press inline-flex items-center gap-1.5 px-3.5 py-2 border bg-transparent border-light-outline-subtle dark:border-dark-outline-subtle font-label text-label-sm text-light-on-surface-muted dark:text-dark-on-surface-muted hover:border-light-outline dark:hover:border-dark-outline hover:text-light-on-surface dark:hover:text-dark-on-surface disabled:cursor-not-allowed ${focusRingClass}`}
                >
                  {busy === 'skip' ? (
                    <Working />
                  ) : (
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                      skip_next
                    </span>
                  )}
                  <span>{busy === 'skip' ? 'Skipping...' : 'Skip Question'}</span>
                </button>
              </div>

              {neutralBannerText && (
                <p className="font-mono text-[11px] text-light-on-surface-muted dark:text-dark-on-surface-muted px-0.5">
                  {neutralBannerText}
                </p>
              )}
            </div>
            {message && (
              <p
                role="alert"
                className="px-3 py-2 border border-light-error dark:border-dark-error bg-light-surface-container dark:bg-dark-surface-container font-body text-body-sm text-light-on-surface dark:text-dark-on-surface"
              >
                {message}
              </p>
            )}
          </div>
        </div>
      </main>

      {/* Persistent Bottom Navigation Bar */}
      <footer className="w-full shrink-0 border-t border-light-outline-subtle/60 dark:border-dark-outline-subtle/60 bg-light-surface/95 dark:bg-dark-surface/95">
        <div className="max-w-5xl mx-auto px-gutter-md md:px-page-margin py-2.5 lg:py-2.5 flex items-center justify-between gap-gutter-sm sm:gap-gutter-md">
          {/* Bottom-Left: Previous + Submitted Answers Drawer Trigger. On phones the words need the room, so most icons go. */}
          <div className="flex items-center gap-gutter-sm shrink-0">
            <button
              type="button"
              disabled={isFirst || isSubmitting}
              onClick={handlePrevious}
              className={`dta-press shrink-0 inline-flex items-center justify-center gap-gutter-xs px-3 sm:px-gutter-md py-2.5 bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface border border-light-outline dark:border-dark-outline disabled:bg-light-surface-container-low dark:disabled:bg-dark-surface-container-low disabled:text-light-on-surface-muted dark:disabled:text-dark-on-surface-muted disabled:border-light-outline-subtle dark:disabled:border-dark-outline-subtle disabled:cursor-not-allowed whitespace-nowrap ${focusRingClass}`}
            >
              <span className="contents max-sm:hidden">
                {busy === 'previous' ? (
                  <Working />
                ) : (
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    arrow_back
                  </span>
                )}
              </span>
              <span className="font-label text-label-lg">{busy === 'previous' ? 'Loading...' : 'Previous'}</span>
            </button>
            <button
              ref={reviewTriggerRef}
              type="button"
              disabled={answered === 0}
              onClick={handleOpenReview}
              className={`dta-press shrink-0 inline-flex items-center justify-center gap-gutter-xs px-2.5 sm:px-gutter-md py-2.5 bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface border border-light-outline dark:border-dark-outline disabled:bg-light-surface-container-low dark:disabled:bg-dark-surface-container-low disabled:text-light-on-surface-muted dark:disabled:text-dark-on-surface-muted disabled:border-light-outline-subtle dark:disabled:border-dark-outline-subtle disabled:cursor-not-allowed whitespace-nowrap ${focusRingClass}`}
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                history
              </span>
              <span className="font-label text-label-lg">
                <span className="max-sm:sr-only">Review Answers</span>
                {answered > 0 && <span className="max-[374px]:sr-only"> ({answered})</span>}
              </span>
            </button>
          </div>

          {/* Center Progress & Keyboard Legend */}
          <p className="hidden lg:block font-mono text-mono-sm text-light-on-surface-muted dark:text-dark-on-surface-muted tabular-nums">
            Saved as you go • Press 1–{question.options.length} to answer
          </p>

          {/* Bottom-Right: choosing an answer goes on by itself. Only while looking back is there a button to the next question. */}
          <div className="flex items-center shrink-0">
            {earlier ? (
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => !isDoubleClick() && goOn()}
                className={`dta-press shrink-0 inline-flex items-center justify-center gap-gutter-xs px-3 sm:px-gutter-md py-2.5 bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface border border-light-outline dark:border-dark-outline disabled:cursor-not-allowed whitespace-nowrap ${focusRingClass}`}
              >
                <span className="font-label text-label-lg">{busy === 'next' ? 'Loading...' : 'Next'}</span>
                <span className="contents max-sm:hidden">
                  {busy === 'next' ? (
                    <Working />
                  ) : (
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      arrow_forward
                    </span>
                  )}
                </span>
              </button>
            ) : (
              <span className="inline-flex items-center gap-gutter-sm font-mono text-mono-sm whitespace-nowrap">
                {busy === 'answer' ? (
                  <>
                    Saving... <Working />
                  </>
                ) : (
                  <span className="max-sm:hidden">Choose an answer</span>
                )}
              </span>
            )}
          </div>
        </div>
      </footer>

      {/* Finish now: the browser keeps focus inside the dialog, and Escape closes it */}
      <dialog
        ref={finishRef}
        aria-labelledby="finish-title"
        className="m-auto w-[calc(100%-2rem)] max-w-md p-gutter-lg bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface border border-light-outline dark:border-dark-outline backdrop:bg-brand-navy/45 dark:backdrop:bg-black/60"
      >
        <div className="flex flex-col gap-gutter-md">
          <h2 id="finish-title" className="font-headline text-headline-md">
            {endsAtClosing ? 'Skip the last questions?' : 'Finish now?'}
          </h2>
          <p className="font-body text-body-md text-light-on-surface-muted dark:text-dark-on-surface-muted">
            {endsAtClosing
              ? 'You have finished all stages. The remaining questions are about learning and experience, and you can skip them without affecting your result. Your test counts as completed, and you cannot add answers later.'
              : `You are at question ${open.position + 1} of up to ${maxQuestions}. Your summary will use only the answers you have given so far, and you cannot add more to this test later. With few answers it may not suggest a direction. It stays in your history as finished early, and does not count as a completed test.`}
            {cooldownDays > 0 && ` Your next test can start ${cooldownDays} ${cooldownDays === 1 ? 'day' : 'days'} after this one ends.`}
          </p>
          <div className="flex flex-wrap justify-end gap-gutter-sm">
            <button
              type="button"
              onClick={() => finishRef.current?.close()}
              className={`dta-press px-gutter-md py-2.5 bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline font-label text-label-lg ${focusRingClass}`}
            >
              Keep going
            </button>
            <button
              type="button"
              onClick={handleFinish}
              className={`dta-press px-gutter-md py-2.5 bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border border-light-outline dark:border-dark-outline font-label text-label-lg ${focusRingClass}`}
            >
              {endsAtClosing ? 'Skip and see results' : 'Finish and see results'}
            </button>
          </div>
        </div>
      </dialog>

      {/* Answers are removed only after the student has seen which ones */}
      <dialog
        ref={removalRef}
        aria-labelledby="removal-title"
        onClose={() => removal && handleKeepAnswers()}
        className="m-auto w-[calc(100%-2rem)] max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto p-gutter-lg bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface border border-light-outline dark:border-dark-outline backdrop:bg-brand-navy/45 dark:backdrop:bg-black/60"
      >
        {removal && <Removal removal={removal} question={question} onKeep={handleKeepAnswers} onRemove={handleRemoveAnswers} focusRingClass={focusRingClass} />}
      </dialog>

      {/* Read-Only Submitted Responses Drawer */}
      {isReviewOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-labelledby="review-drawer-title"
        >
          <div
            className="fixed inset-0 bg-brand-navy/45 dark:bg-black/60"
            onClick={handleCloseReview}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-full max-w-md h-full bg-light-surface dark:bg-dark-surface border-l border-light-outline dark:border-dark-outline flex flex-col dta-rule-y">
            <div className="shrink-0 p-gutter-md md:p-gutter-lg border-b border-light-outline dark:border-dark-outline bg-light-surface-container dark:bg-dark-surface-container flex items-start justify-between gap-gutter-md">
              <div className="flex flex-col gap-1">
                <span className="font-mono text-[11px] uppercase tracking-wider text-light-primary-text dark:text-dark-primary">
                  Read-Only Log
                </span>
                <h2
                  id="review-drawer-title"
                  className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface"
                >
                  Submitted Responses ({answered})
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
                  To change an answer in the stage you are in, close this list and press Previous.
                </p>
              </div>
              <button
                ref={drawerCloseRef}
                type="button"
                aria-label="Close submitted responses drawer"
                onClick={handleCloseReview}
                className={`dta-press inline-flex items-center justify-center w-9 h-9 bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline shrink-0 ${focusRingClass}`}
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  close
                </span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-gutter-md md:p-gutter-lg flex flex-col gap-gutter-sm">
              {review.text && (
                <p className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted" role="status">
                  {review.text}
                </p>
              )}
              {review.answers.map((item) => {
                const badge = getStatusBadgeMeta(item.status);
                return (
                  <article
                    key={item.position}
                    className="p-gutter-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline flex flex-col gap-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] text-light-on-surface-muted dark:text-dark-on-surface-muted tabular-nums">
                        #{item.position + 1}
                      </span>
                      <span className={`px-2 py-0.5 border font-label text-[11px] ${badge.classes}`}>
                        {badge.label}
                      </span>
                    </div>
                    <p className="font-title text-body-md leading-snug text-light-on-surface dark:text-dark-on-surface break-words">
                      {item.text}
                    </p>
                    {item.answer && (
                      <p className="font-body text-body-sm leading-snug text-light-on-surface-muted dark:text-dark-on-surface-muted break-words">
                        {item.answer}
                      </p>
                    )}
                  </article>
                );
              })}
            </div>

            <div className="shrink-0 p-gutter-md border-t border-light-outline dark:border-dark-outline bg-light-surface-container dark:bg-dark-surface-container">
              <button
                type="button"
                onClick={handleCloseReview}
                className={`dta-press w-full inline-flex items-center justify-center px-gutter-lg py-2.5 bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border border-light-outline dark:border-dark-outline font-label text-label-lg ${focusRingClass}`}
              >
                Back to Current Question
              </button>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
};
