'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { BrandMark } from '@/src/components/BrandMark';
import { LocalDate } from '@/src/components/LocalDate';
import { NextSurveyDate } from '@/src/components/NextSurveyDate';
import { TestChip } from '@/src/components/TestBanner';
import { ThemeToggle } from '@/src/components/ThemeToggle';
import { careerLook } from '@/src/lib/career-look';
import { resultTitle } from '@/src/lib/result';

const HISTORY_PAGE_SIZE = 2;

/** Attempts that ended without a result. */
const CLOSED = {
  expired: {
    label: 'Expired',
    title: 'This survey was not finished in time',
    text: 'A survey expires after 30 days without an answer, so there is no report. You can start a fresh survey whenever you are ready.',
  },
  superseded: {
    label: 'Replaced',
    title: 'The questions have changed',
    text: 'This survey was started with an earlier version of the questions and cannot continue, so there is no report. You can start a fresh survey whenever you are ready.',
  },
};

function formatResponseCountSummary({ questionsSeen, skipped, notTriedYet }) {
  const answered = questionsSeen - skipped - notTriedYet;
  const extras = [];
  if (skipped > 0) extras.push(`${skipped} skipped`);
  if (notTriedYet > 0) extras.push(`${notTriedYet} not tried yet`);

  return {
    primary: `${answered} question${answered === 1 ? '' : 's'} answered`,
    secondary: extras.length > 0 ? extras.join(' · ') : null,
  };
}

/** `attempts` come from the server, newest first. `next` says whether the student has to wait for the next survey. */
export const SurveyHistoryPage = ({ attempts, next }) => {
  const router = useRouter();
  const [currentPage, setCurrentPage] = useState(0);

  const totalPages = Math.max(1, Math.ceil(attempts.length / HISTORY_PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages - 1);
  const paginatedAttempts = attempts.slice(safePage * HISTORY_PAGE_SIZE, (safePage + 1) * HISTORY_PAGE_SIZE);

  return (
    <div className="dta-page-transition min-h-(--dta-screen) flex flex-col">
      {/* Top Navigation */}
      <header className="w-full shrink-0 border-b-2 border-light-outline dark:border-dark-outline bg-light-surface dark:bg-dark-surface">
        <div className="max-w-5xl mx-auto px-gutter-md md:px-page-margin py-2.5 flex items-center justify-between gap-gutter-sm">
          <BrandMark to="/dashboard" hideSubtitleOnMobile size="sm" />

          <div className="flex items-center gap-gutter-xs sm:gap-gutter-sm shrink-0">
            <button
              type="button"
              onClick={() => router.push('/dashboard')}
              className="dta-press shrink-0 inline-flex items-center justify-center gap-1 px-2.5 sm:px-gutter-md py-1.5 rounded-full bg-transparent text-light-on-surface dark:text-dark-on-surface border-2 border-transparent hover:border-light-outline dark:hover:border-dark-outline hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high transition-colors duration-button-press"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                arrow_back
              </span>
              <span className="font-label text-label-lg">
                <span className="max-[374px]:sr-only">Back to </span>Dashboard
              </span>
            </button>
            <ThemeToggle />
          </div>
        </div>
      </header>

      {/* Main History Stage */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-gutter-md md:px-page-margin py-4 lg:py-[clamp(12px,2dvh,24px)] flex flex-col justify-between gap-4 lg:gap-3">
        {/* Header */}
        <section className="shrink-0 flex flex-col md:flex-row md:items-end justify-between gap-3">
          <div className="flex flex-col gap-1">
            <span className="font-mono text-mono-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
              SURVEY ARCHIVE
            </span>
            <h1 className="font-display text-display-md-mobile md:text-[clamp(26px,3.6dvh,38px)] md:leading-[1.1] text-light-on-surface dark:text-dark-on-surface">
              Your Journey So Far.
            </h1>
            <p className="font-body text-body-md text-light-on-surface-muted dark:text-dark-on-surface-muted max-w-prose">
              Revisit your saved reports or continue a survey in progress.
            </p>
            {next.waitUntil && (
              <p className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface max-w-prose">
                <NextSurveyDate waitUntil={next.waitUntil} remaining={next.remaining} />
              </p>
            )}
          </div>
        </section>

        {attempts.length > 0 ? (
          <div className="flex-1 flex flex-col justify-between gap-3">
            <section
              className="relative flex flex-col gap-3.5 lg:gap-3 lg:my-auto"
              aria-label="Survey attempts timeline"
            >
              <div
                className="hidden sm:block absolute left-5 top-8 bottom-8 w-0.5 bg-light-outline-subtle dark:bg-dark-outline-subtle"
                aria-hidden="true"
              />

              {paginatedAttempts.map((att) => {
                const isWip = att.status === 'in_progress';
                const closed = CLOSED[att.status];
                const countSummary = formatResponseCountSummary(att);
                const dateStr = <LocalDate iso={att.result ? att.closedAt : att.startedAt} />;

                // 1. In-Progress Session
                if (isWip) {
                  return (
                    <div key={att.attemptId} className="relative sm:pl-14">
                      <span
                        className="dta-pulse-ring hidden sm:block w-10 h-10 rounded-full border-2 border-light-milestone dark:border-dark-milestone absolute left-0 top-6 z-0 pointer-events-none"
                        aria-hidden="true"
                      />
                      <span className="hidden sm:inline-flex items-center justify-center w-10 h-10 rounded-full bg-light-milestone dark:bg-dark-milestone text-light-on-milestone dark:text-dark-on-milestone border-2 border-light-outline dark:border-dark-outline dta-shadow-sm absolute left-0 top-6 z-10">
                        <span className="material-symbols-outlined text-[20px] dta-node-pulse" aria-hidden="true">
                          pending
                        </span>
                      </span>

                      <article className="group dta-card-hover bg-light-surface-container dark:bg-dark-surface-container border-2 border-light-outline dark:border-dark-outline rounded-xl p-4 lg:p-4 dta-shadow-md flex flex-col gap-2.5">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-mono-md text-light-on-surface dark:text-dark-on-surface">
                              Started {dateStr}
                            </span>
                            <span className="px-3 py-0.5 rounded-full bg-light-milestone dark:bg-dark-milestone text-light-on-milestone dark:text-dark-on-milestone border border-light-outline font-label text-label-sm">
                              In Progress
                            </span>
                          </div>

                          <button
                            type="button"
                            onClick={() => router.push(`/survey/${att.attemptId}`)}
                            className="dta-press self-start sm:self-auto shrink-0 inline-flex items-center justify-center gap-gutter-xs px-5 py-2 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border-2 border-light-outline dark:border-dark-outline dta-shadow-md"
                          >
                            <span className="font-label text-label-lg">Continue Survey</span>
                            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                              play_arrow
                            </span>
                          </button>
                        </div>

                        <div className="flex flex-col gap-1 pt-2.5 border-t-2 border-light-outline-subtle dark:border-dark-outline-subtle">
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                            <span className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface tabular-nums">
                              {countSummary.primary}
                            </span>
                            {countSummary.secondary && (
                              <span className="font-mono text-[11.5px] text-light-on-surface-muted dark:text-dark-on-surface-muted">
                                ({countSummary.secondary})
                              </span>
                            )}
                          </div>
                          <h2 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                            Survey in progress
                          </h2>
                          <p className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
                            Pick up right where you left off. Your descriptive report is created once you
                            finish.
                          </p>
                        </div>
                      </article>
                    </div>
                  );
                }

                // 2. Expired or replaced: ended without a result
                if (closed) {
                  return (
                    <div key={att.attemptId} className="relative sm:pl-14">
                      <span className="hidden sm:inline-flex items-center justify-center w-10 h-10 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface-muted dark:text-dark-on-surface-muted border-2 border-light-outline dark:border-dark-outline dta-shadow-sm absolute left-0 top-6 z-10">
                        <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                          pause_circle
                        </span>
                      </span>

                      <article className="group dta-card-hover bg-light-surface-container dark:bg-dark-surface-container border-2 border-light-outline dark:border-dark-outline rounded-xl p-4 lg:p-4 dta-shadow-md flex flex-col gap-2.5">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-mono-md text-light-on-surface dark:text-dark-on-surface">
                              Started {dateStr}
                            </span>
                            <span className="inline-flex items-center gap-1 px-3 py-0.5 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface border border-light-outline font-label text-label-sm">
                              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                                stop_circle
                              </span>
                              {closed.label}
                            </span>
                          </div>

                          <span className="self-start sm:self-auto px-3 py-1 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-subtle dark:border-dark-outline-subtle font-label text-label-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
                            No report generated
                          </span>
                        </div>

                        <div className="flex flex-col gap-1 pt-2.5 border-t-2 border-light-outline-subtle dark:border-dark-outline-subtle">
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                            <span className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface tabular-nums">
                              {att.questionsSeen} {att.questionsSeen === 1 ? 'question' : 'questions'} seen
                            </span>
                          </div>
                          <h2 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                            {closed.title}
                          </h2>
                          <p className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
                            {closed.text}
                          </p>
                        </div>
                      </article>
                    </div>
                  );
                }

                // 3. Finished, by answering everything or early
                const { leadingCareers, headline, isTest } = att.result;
                const isInconclusive = leadingCareers.length === 0;
                const isShifted = att.feedbackType === 'partial' || att.feedbackType === 'different';
                const alignLabel = isShifted
                  ? 'Updated Preferences'
                  : att.feedbackType === 'aligned'
                    ? 'Confirmed Directions'
                    : att.feedbackType
                      ? 'Preferences Shared'
                      : 'Feedback Pending';

                return (
                  <div key={att.attemptId} className="relative sm:pl-14">
                    <span
                      className={`hidden sm:inline-flex items-center justify-center w-10 h-10 rounded-full border-2 border-light-outline dark:border-dark-outline dta-shadow-sm absolute left-0 top-6 z-10 ${
                        isInconclusive
                          ? 'bg-light-milestone dark:bg-dark-milestone text-light-on-milestone dark:text-dark-on-milestone'
                          : 'bg-light-secondary dark:bg-dark-secondary text-light-on-secondary dark:text-dark-on-secondary'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                        {isInconclusive ? 'explore' : 'check'}
                      </span>
                    </span>

                    <article className="group dta-card-hover bg-light-surface-container dark:bg-dark-surface-container border-2 border-light-outline dark:border-dark-outline rounded-xl p-4 lg:p-4 dta-shadow-md flex flex-col gap-2.5">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-mono-md text-light-on-surface dark:text-dark-on-surface">
                            Finished {dateStr}
                          </span>
                          <span className="px-3 py-0.5 rounded-full bg-light-secondary dark:bg-dark-secondary text-light-on-secondary dark:text-dark-on-secondary border border-light-outline font-label text-label-sm">
                            {att.status === 'completed' ? 'Completed' : 'Finished Early'}
                          </span>
                          {/* A survey that was finished early takes no feedback. */}
                          {att.status === 'completed' && (
                            <span
                              className={`inline-flex items-center gap-1 px-3 py-0.5 rounded-full border border-light-outline font-label text-label-sm ${
                                isShifted
                                  ? 'bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container'
                                  : 'bg-light-tertiary dark:bg-dark-tertiary text-light-on-tertiary dark:text-dark-on-tertiary'
                              }`}
                            >
                              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                                {isShifted ? 'swap_horiz' : att.feedbackType ? 'verified' : 'rate_review'}
                              </span>
                              {alignLabel}
                            </span>
                          )}
                          {isTest && <TestChip />}
                          <span className="font-mono text-[11px] text-light-on-surface-muted dark:text-dark-on-surface-muted">
                            Survey {att.number}
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => router.push(`/results/${att.attemptId}`)}
                          className="dta-press self-start sm:self-auto shrink-0 inline-flex items-center justify-center gap-gutter-xs px-5 py-2 rounded-full bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface border-2 border-light-outline dark:border-dark-outline dta-shadow-md"
                        >
                          <span className="font-label text-label-lg">View Results</span>
                          <span
                            className="material-symbols-outlined text-[20px] transition-transform duration-150 group-hover:translate-x-0.5"
                            aria-hidden="true"
                          >
                            chevron_right
                          </span>
                        </button>
                      </div>

                      <div className="flex flex-col gap-2 pt-2.5 border-t-2 border-light-outline-subtle dark:border-dark-outline-subtle">
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                          <span className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface tabular-nums">
                            {countSummary.primary}
                          </span>
                          {countSummary.secondary && (
                            <span className="font-mono text-[11.5px] text-light-on-surface-muted dark:text-dark-on-surface-muted">
                              ({countSummary.secondary})
                            </span>
                          )}
                        </div>

                        <h2 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                          {resultTitle(leadingCareers, headline)}
                        </h2>
                        {isInconclusive ? (
                          <p className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted max-w-2xl">
                            No career direction is put forward. The report shows where your answers do and do not point so
                            far.
                          </p>
                        ) : (
                          <div className="flex flex-wrap items-center gap-2">
                            {leadingCareers.map((career) => (
                              <div
                                key={career.id}
                                className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-high border-2 border-light-outline dark:border-dark-outline dta-shadow-sm"
                              >
                                <span
                                  className={`inline-flex items-center justify-center w-6 h-6 rounded-sm border border-light-outline shrink-0 ${careerLook(career.id).colorClass}`}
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
                        )}
                      </div>
                    </article>
                  </div>
                );
              })}
            </section>

            {/* Pagination Footer */}
            <nav
              className="shrink-0 flex flex-wrap items-center justify-between gap-2 pt-2 border-t-2 border-light-outline-subtle dark:border-dark-outline-subtle"
              aria-label="Survey history pagination"
            >
              <span className="font-mono text-mono-sm text-light-on-surface-muted dark:text-dark-on-surface-muted tabular-nums">
                Showing {safePage * HISTORY_PAGE_SIZE + 1}–
                {Math.min((safePage + 1) * HISTORY_PAGE_SIZE, attempts.length)} of {attempts.length} records
              </span>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={safePage === 0}
                  onClick={() => setCurrentPage((p) => Math.max(0, p - 1))}
                  className="dta-press inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container border-2 border-light-outline dark:border-dark-outline font-label text-label-sm dta-shadow-sm disabled:opacity-45 disabled:shadow-none disabled:cursor-not-allowed"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    chevron_left
                  </span>
                  <span>Previous</span>
                </button>
                <span className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface px-1 tabular-nums">
                  Page {safePage + 1} of {totalPages}
                </span>
                <button
                  type="button"
                  disabled={safePage >= totalPages - 1}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages - 1, p + 1))}
                  className="dta-press inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container border-2 border-light-outline dark:border-dark-outline font-label text-label-sm dta-shadow-sm disabled:opacity-45 disabled:shadow-none disabled:cursor-not-allowed"
                >
                  <span>Next</span>
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    chevron_right
                  </span>
                </button>
              </div>
            </nav>
          </div>
        ) : (
          <section
            className="lg:my-auto bg-light-surface-container dark:bg-dark-surface-container border-2 border-light-outline dark:border-dark-outline rounded-xl p-gutter-lg lg:p-gutter-xl dta-shadow-lg flex flex-col items-center text-center gap-gutter-md"
            aria-label="No surveys yet"
          >
            <div className="w-28 h-28 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low border-2 border-light-outline dark:border-dark-outline dta-shadow-sm flex items-center justify-center">
              <svg className="w-20 h-20 dta-float" viewBox="0 0 80 80" fill="none" aria-hidden="true">
                <circle className="dta-pulse-ring" cx="40" cy="40" r="30" stroke="#FF6B35" strokeWidth="2" />
                <circle cx="40" cy="40" r="25" fill="#FFE066" stroke="#1B1F3B" strokeWidth="3" />
                <g className="dta-compass-needle">
                  <polygon
                    points="40,21 47,40 40,59 33,40"
                    fill="#FF6B35"
                    stroke="#1B1F3B"
                    strokeWidth="2.5"
                    strokeLinejoin="round"
                  />
                </g>
                <circle cx="40" cy="40" r="4" fill="#FFF8F0" stroke="#1B1F3B" strokeWidth="2" />
              </svg>
            </div>

            <div className="flex flex-col gap-gutter-xs max-w-md">
              <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                Your map is ready to be drawn.
              </h2>
              <p className="font-body text-body-md text-light-on-surface-muted dark:text-dark-on-surface-muted">
                You haven&apos;t taken a discovery survey yet. Start your first check-in to explore technology career
                directions at your own pace.
              </p>
            </div>

            <button
              type="button"
              onClick={() => router.push('/survey/intro')}
              className="group dta-press inline-flex items-center justify-center gap-gutter-sm px-gutter-xl py-3 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border-2 border-light-outline dark:border-dark-outline dta-shadow-md"
            >
              <span className="font-label text-label-lg">Start My First Survey</span>
              <span
                className="material-symbols-outlined text-[20px] transition-transform duration-150 group-hover:translate-x-1"
                aria-hidden="true"
              >
                arrow_forward
              </span>
            </button>
          </section>
        )}
      </main>
    </div>
  );
};
