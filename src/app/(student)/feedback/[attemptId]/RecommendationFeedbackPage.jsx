'use client';

import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { BrandMark } from '@/src/components/BrandMark';
import { Compass } from '@/src/components/Hairline';
import { TestChip } from '@/src/components/TestBanner';
import { ThemeToggle } from '@/src/components/ThemeToggle';
import { saveFeedback } from '@/src/lib/assessment-client';
import { careerLook } from '@/src/lib/career-look';
import { addRole, suggestRoles } from '@/src/lib/career-roles';
import { isTestResult, leadingCareers } from '@/src/lib/result';
import { RoleInput } from './RoleInput';

const NORMAL = 'text-light-on-surface dark:text-dark-on-surface';
const MUTED = 'text-light-on-surface-muted dark:text-dark-on-surface-muted';
/** On the solid ink of a chosen answer. */
const CHOSEN = 'text-light-on-secondary dark:text-dark-on-secondary';

/** `saved` is the feedback sent earlier, or null. Sending it again replaces it. */
export const RecommendationFeedbackPage = ({ attemptId, result, saved }) => {
  const router = useRouter();
  const leading = leadingCareers(result);
  // Without a leading direction there is nothing to confirm, so the page asks for general interests instead.
  const isInconclusive = leading.length === 0;

  // Every result lists all 16 directions. None is preselected unless the student chose it before.
  const allCareerDirections = useMemo(
    () => result.groups.flatMap((group) => group.careers).sort((a, b) => a.name.localeCompare(b.name)),
    [result],
  );

  const [choice, setChoice] = useState(saved?.responseType ?? null);
  const [selectedDirectionIds, setSelectedDirectionIds] = useState(saved?.preferredCareerIds ?? []);
  const [roles, setRoles] = useState(saved?.suggestedRoles ?? []);
  const [roleText, setRoleText] = useState('');
  // What happened to the last role: { message } or { problem }.
  const [roleNote, setRoleNote] = useState({});
  const [isSending, setIsSending] = useState(false);
  const [message, setMessage] = useState('');
  const [confirmedType, setConfirmedType] = useState(null);

  const handleSelectChoice = (next) => {
    if (confirmedType || isSending) return;
    setChoice(next);
  };

  const handleToggleDirection = (id) => {
    if (confirmedType || isSending) return;
    setSelectedDirectionIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  /** Returns the new choice, or null if this is no career role that can be added. */
  const handleAddRole = (text) => {
    const added = addRole({ roles, directionIds: selectedDirectionIds }, text, allCareerDirections);
    setRoleNote({ message: added.message, problem: added.problem });
    if (added.problem) return null;
    setRoles(added.roles);
    setSelectedDirectionIds(added.directionIds);
    setRoleText('');
    return added;
  };

  const getConfirmDelay = () => {
    const prefersReduced =
      typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
    return prefersReduced ? 120 : 620;
  };

  const handleSubmitFeedback = async (responseType) => {
    if (confirmedType || isSending) return;
    // "These feel right" confirms the report, so it selects nothing else.
    let choices = { roles: [], directionIds: [] };
    if (responseType !== 'aligned') {
      choices = { roles, directionIds: selectedDirectionIds };
      // A role that was typed but not added yet counts too.
      if (roleText.trim()) choices = handleAddRole(roleText);
      if (!choices) return;
    }
    setIsSending(true);
    setMessage('');
    const { error } = await saveFeedback(attemptId, { responseType, preferredCareerIds: choices.directionIds, suggestedRoles: choices.roles });
    setIsSending(false);
    if (error) {
      setMessage(error.message);
      return;
    }
    setConfirmedType(responseType);
    window.setTimeout(() => router.push(`/complete/${attemptId}`), getConfirmDelay());
  };

  const canSubmitMulti = selectedDirectionIds.length + roles.length > 0 || roleText.trim() !== '';

  const focusRingClass =
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary focus-visible:ring-offset-2 focus-visible:ring-offset-light-surface dark:focus-visible:ring-offset-dark-surface';

  return (
    <div className="dta-page-transition min-h-(--dta-screen) flex flex-col">
      {/* Compact Top Header */}
      <header className="w-full shrink-0 border-b border-light-outline dark:border-dark-outline bg-light-surface dark:bg-dark-surface">
        <div className="max-w-5xl mx-auto px-gutter-md md:px-page-margin py-2 flex items-center justify-between gap-gutter-md">
          <BrandMark to="/dashboard" hideSubtitleOnMobile size="sm" />
          <div className="flex items-center gap-gutter-xs sm:gap-gutter-sm shrink-0">
            <button
              type="button"
              onClick={() => router.push(`/results/${attemptId}`)}
              className={`dta-press shrink-0 inline-flex items-center justify-center px-2.5 sm:px-gutter-md py-1.5 bg-transparent text-light-on-surface dark:text-dark-on-surface border border-transparent hover:border-light-outline dark:hover:border-dark-outline hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high ${focusRingClass}`}
            >
              <span className="font-label text-label-sm">Back to Results</span>
            </button>
            <button
              type="button"
              onClick={() => router.push('/dashboard')}
              className={`hidden sm:inline-flex dta-press shrink-0 items-center justify-center px-gutter-md py-1.5 bg-transparent text-light-on-surface dark:text-dark-on-surface border border-transparent hover:border-light-outline dark:hover:border-dark-outline hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high ${focusRingClass}`}
            >
              <span className="font-label text-label-sm">Dashboard</span>
            </button>
            <ThemeToggle />
          </div>
        </div>
      </header>

      {/* Compact Responsive Feedback Stage */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-gutter-md md:px-page-margin py-3 lg:py-[clamp(8px,1.4dvh,18px)] flex flex-col justify-center gap-2.5 lg:gap-[clamp(8px,1.3dvh,14px)]">
        {/* Heading */}
        <section className="flex flex-col gap-gutter-sm pb-gutter-sm">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[10.5px] text-light-on-surface-muted dark:text-dark-on-surface-muted uppercase tracking-wider">
              {isInconclusive ? 'General Preference Check-In' : 'Recommendation Feedback'}
            </span>
            {isTestResult(result) && <TestChip />}
          </div>
          <h1 className="dta-headline text-[32px] sm:text-[42px] lg:text-[48px] text-light-on-surface dark:text-dark-on-surface text-balance">
            {isInconclusive
              ? 'Which career directions are you curious to explore?'
              : 'Do these career directions feel right for you?'}
          </h1>
          <p className="font-body text-body-sm md:text-body-md text-light-on-surface-muted dark:text-dark-on-surface-muted max-w-3xl text-pretty">
            {isInconclusive
              ? 'Your report does not put any direction forward, so there is nothing to confirm. Share any directions you are curious about—your original report will not change.'
              : 'Tell us how well these directions reflect what you want to explore next. Your feedback is saved, and your original report will not change.'}
          </p>
        </section>

        {/* Assessment Summary Banner Card */}
        {isInconclusive ? (
          <article className="bg-light-milestone/35 dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-3 lg:px-4 lg:py-3 flex items-center justify-between gap-gutter-md">
            <div className="flex flex-col gap-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-0.5 bg-light-milestone dark:bg-dark-milestone text-light-on-milestone dark:text-dark-on-milestone border border-light-outline dark:border-dark-outline font-label text-[11px]">
                  No Leading Direction
                </span>
              </div>
              <p className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface max-w-2xl">
                {result.headline ? `${result.headline.title}. ${result.headline.text}` : 'No direction stands out yet. That is a normal result.'}
              </p>
            </div>
            <Compass className="hidden sm:block w-14 h-14" />
          </article>
        ) : (
          <article className="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-3 lg:px-4 lg:py-3 flex items-center justify-between gap-gutter-md">
            <div className="flex flex-col gap-2 min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-0.5 bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border border-light-outline dark:border-dark-outline font-label text-[11px]">
                  {leading.length > 1 ? 'Supported Career Directions' : 'Supported Career Direction'}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {leading.map((career) => (
                  <div
                    key={career.id}
                    className="inline-flex items-center gap-2 px-3 py-1.5 bg-light-surface-container dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline"
                  >
                    <span
                      className={`inline-flex items-center justify-center w-6 h-6 border border-light-outline dark:border-dark-outline shrink-0 ${careerLook(career.id).colorClass}`}
                    >
                      <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                        {careerLook(career.id).icon}
                      </span>
                    </span>
                    <span className="font-title text-[14px] text-light-on-surface dark:text-dark-on-surface">
                      {career.name}
                    </span>
                  </div>
                ))}
              </div>
            </div>
            <Compass className="hidden sm:block w-14 h-14" />
          </article>
        )}

        {/* Non-Inconclusive Flow: 3 Interactive Options */}
        {!isInconclusive && (
          <section className="grid grid-cols-1 md:grid-cols-3 max-md:[&>*+*]:-mt-px md:[&>*+*]:-ml-px" aria-label="Feedback choices">
            <button
              type="button"
              aria-pressed={choice === 'aligned'}
              onClick={() => handleSelectChoice('aligned')}
              className={`group dta-press text-left p-3.5 border border-light-outline dark:border-dark-outline flex items-start gap-3 ${focusRingClass} ${
                choice === 'aligned'
                  ? 'bg-light-secondary dark:bg-dark-secondary'
                  : 'bg-light-surface-container dark:bg-dark-surface-container hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high'
              }`}
            >
              <span
                className="inline-flex items-center justify-center w-9 h-9 bg-light-surface-container-low dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface border border-light-outline dark:border-dark-outline shrink-0"
              >
                <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
                  thumb_up
                </span>
              </span>
              <div className="flex flex-col gap-0.5 min-w-0">
                <span className={`font-title text-[15px] leading-snug ${choice === 'aligned' ? CHOSEN : NORMAL}`}>
                  Yes, these feel right.
                </span>
                <span className={`font-body text-[12.5px] leading-snug ${choice === 'aligned' ? CHOSEN : MUTED}`}>
                  These directions match what I want to explore.
                </span>
              </div>
            </button>

            <button
              type="button"
              aria-pressed={choice === 'partial'}
              onClick={() => handleSelectChoice('partial')}
              className={`group dta-press text-left p-3.5 border border-light-outline dark:border-dark-outline flex items-start gap-3 ${focusRingClass} ${
                choice === 'partial'
                  ? 'bg-light-secondary dark:bg-dark-secondary'
                  : 'bg-light-surface-container dark:bg-dark-surface-container hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high'
              }`}
            >
              <span
                className="inline-flex items-center justify-center w-9 h-9 bg-light-surface-container-low dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface border border-light-outline dark:border-dark-outline shrink-0"
              >
                <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
                  balance
                </span>
              </span>
              <div className="flex flex-col gap-0.5 min-w-0">
                <span className={`font-title text-[15px] leading-snug ${choice === 'partial' ? CHOSEN : NORMAL}`}>
                  Partially, some directions interest me.
                </span>
                <span
                  className={`font-body text-[12.5px] leading-snug ${choice === 'partial' ? CHOSEN : MUTED}`}
                >
                  I want to pick the mix of paths that fit me best.
                </span>
              </div>
            </button>

            <button
              type="button"
              aria-pressed={choice === 'different'}
              onClick={() => handleSelectChoice('different')}
              className={`group dta-press text-left p-3.5 border border-light-outline dark:border-dark-outline flex items-start gap-3 ${focusRingClass} ${
                choice === 'different'
                  ? 'bg-light-secondary dark:bg-dark-secondary'
                  : 'bg-light-surface-container dark:bg-dark-surface-container hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high'
              }`}
            >
              <span
                className="inline-flex items-center justify-center w-9 h-9 bg-light-surface-container-low dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface border border-light-outline dark:border-dark-outline shrink-0"
              >
                <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
                  explore
                </span>
              </span>
              <div className="flex flex-col gap-0.5 min-w-0">
                <span className={`font-title text-[15px] leading-snug ${choice === 'different' ? CHOSEN : NORMAL}`}>
                  Not quite, I see myself somewhere else.
                </span>
                <span className={`font-body text-[12.5px] leading-snug ${choice === 'different' ? CHOSEN : MUTED}`}>
                  Let me choose the directions that interest me more.
                </span>
              </div>
            </button>
          </section>
        )}

        {/* Conditional Panel A: YES */}
        {!isInconclusive && choice === 'aligned' && (
          <section
            key="panel-aligned"
            className="dta-rule bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-4 md:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md"
            aria-live="polite"
          >
            <div className="flex items-start sm:items-center gap-3">
              <span
                className={`inline-flex items-center justify-center w-10 h-10 bg-light-surface-container text-light-on-surface border border-light-outline dark:border-dark-outline shrink-0 ${
                  confirmedType === 'aligned' ? 'dta-rule' : ''
                }`}
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  {confirmedType === 'aligned' ? 'check_circle' : 'celebration'}
                </span>
              </span>
              <div className="flex flex-col gap-0.5">
                <h2 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
                  {confirmedType === 'aligned' ? 'Thanks for your feedback!' : 'Great—thanks for confirming.'}
                </h2>
                <p className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface-muted">
                  Your report stays in your test history.
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={confirmedType !== null || isSending}
              onClick={() => handleSubmitFeedback('aligned')}
              className={`group dta-press shrink-0 inline-flex items-center justify-center gap-2 px-6 py-2.5 border border-light-outline dark:border-dark-outline ${focusRingClass} ${
                confirmedType === 'aligned'
                  ? 'dta-rule bg-light-milestone dark:bg-dark-milestone text-light-on-milestone dark:text-dark-on-milestone'
                  : 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
              }`}
            >
              <span className="font-label text-label-lg">
                {isSending ? 'Saving...' : confirmedType === 'aligned' ? 'Confirmed!' : 'Confirm & Continue'}
              </span>
              <span
                className="material-symbols-outlined text-[18px]"
                aria-hidden="true"
              >
                {confirmedType === 'aligned' ? 'check_circle' : 'arrow_forward'}
              </span>
            </button>
          </section>
        )}

        {/* Conditional Panel B: Partial, Different, or General Preference (Inconclusive) */}
        {(isInconclusive || choice === 'partial' || choice === 'different') && (
          <section
            key={isInconclusive ? 'panel-general' : `panel-${choice}`}
            className="dta-rule bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-3 lg:px-4 lg:py-3 flex flex-col gap-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-title text-[16px] leading-tight text-light-on-surface dark:text-dark-on-surface">
                  {isInconclusive
                    ? 'Select any directions you would like to explore (optional)'
                    : choice === 'partial'
                      ? 'Which career directions interest you most right now?'
                      : 'Which career directions fit you better?'}
                </h2>
                <p className="font-body text-[12.5px] text-light-on-surface-muted dark:text-dark-on-surface-muted">
                  Choose from all 16 directions—multiple selections are welcome.
                </p>
              </div>
              <span className="px-2.5 py-0.5 bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-mono text-[11px] tabular-nums">
                {selectedDirectionIds.length} selected
              </span>
            </div>

            <div
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-1.5"
              role="group"
              aria-label="All 16 career directions"
            >
              {allCareerDirections.map((opt) => {
                const isPicked = selectedDirectionIds.includes(opt.id);
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={isPicked}
                    onClick={() => handleToggleDirection(opt.id)}
                    className={`dta-press text-left px-2.5 py-1.5 border flex items-center justify-between gap-1.5 ${focusRingClass} ${
                      isPicked
                        ? 'bg-light-primary-container dark:bg-dark-primary-container border-light-primary dark:border-dark-primary'
                        : 'bg-light-surface-container-low dark:bg-dark-surface-container-low border-light-outline dark:border-dark-outline hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high'
                    }`}
                  >
                    <span className="font-title text-[12.5px] leading-tight text-light-on-surface dark:text-dark-on-surface truncate">
                      {opt.name}
                    </span>
                    <span
                      className={`material-symbols-outlined text-[16px] shrink-0 ${
                        isPicked
                          ? 'text-light-primary dark:text-dark-primary'
                          : 'text-light-on-surface-muted dark:text-dark-on-surface-muted'
                      }`}
                      aria-hidden="true"
                    >
                      {isPicked ? 'check_box' : 'check_box_outline_blank'}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-col md:flex-row md:items-end justify-between gap-2.5 md:gap-gutter-md pt-0.5">
              <RoleInput
                text={roleText}
                onText={(text) => {
                  setRoleText(text);
                  setRoleNote({});
                }}
                suggestions={suggestRoles(roleText, { roles, directionIds: selectedDirectionIds }, allCareerDirections)}
                roles={roles}
                onAdd={handleAddRole}
                onRemove={(role) => {
                  setRoles((prev) => prev.filter((other) => other !== role));
                  setRoleNote({ message: `${role} was removed.` });
                }}
                message={roleNote.message}
                problem={roleNote.problem}
                disabled={confirmedType !== null || isSending}
              />

              <button
                type="button"
                disabled={confirmedType !== null || isSending || !canSubmitMulti}
                onClick={() => handleSubmitFeedback(isInconclusive ? 'general_preference' : choice || 'different')}
                className={`group dta-press shrink-0 inline-flex items-center justify-center gap-2 px-6 py-2.5 border whitespace-nowrap ${focusRingClass} ${
                  confirmedType !== null
                    ? 'dta-rule bg-light-secondary dark:bg-dark-secondary text-light-on-secondary dark:text-dark-on-secondary border-light-outline dark:border-dark-outline'
                    : !canSubmitMulti
                      ? 'bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface-muted dark:text-dark-on-surface-muted border-light-outline-subtle dark:border-dark-outline-subtle cursor-not-allowed'
                      : 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border-light-outline dark:border-dark-outline'
                }`}
              >
                <span className="font-label text-label-lg">
                  {isSending
                    ? 'Saving...'
                    : confirmedType !== null
                      ? 'Thank You!'
                      : isInconclusive
                        ? 'Submit My Preferences'
                        : 'Submit Feedback'}
                </span>
                <span
                  className="material-symbols-outlined text-[18px]"
                  aria-hidden="true"
                >
                  {confirmedType !== null ? 'check_circle' : 'send'}
                </span>
              </button>
            </div>
          </section>
        )}

        {message && (
          <p
            role="alert"
            className="px-3 py-2 border border-light-error dark:border-dark-error bg-light-surface-container dark:bg-dark-surface-container font-body text-body-sm text-light-on-surface dark:text-dark-on-surface"
          >
            {message}
          </p>
        )}
      </main>
    </div>
  );
};
