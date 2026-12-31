'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { BrandMark } from '@/src/components/BrandMark';
import { Compass } from '@/src/components/Hairline';
import { LocalDate } from '@/src/components/LocalDate';
import { Masthead } from '@/src/components/Masthead';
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
    title: 'This test was not finished in time',
    text: 'A test expires after 30 days without an answer, so there is no report. You can start a fresh test whenever you are ready.',
  },
  superseded: {
    label: 'Replaced',
    title: 'The questions have changed',
    text: 'This test was started with an earlier version of the questions and cannot continue, so there is no report. You can start a fresh test whenever you are ready.',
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
      <header className="w-full shrink-0 border-b border-light-outline dark:border-dark-outline bg-light-surface dark:bg-dark-surface">
        <div className="max-w-5xl mx-auto px-gutter-md md:px-page-margin py-2.5 flex items-center justify-between gap-gutter-sm">
          <BrandMark to="/dashboard" hideSubtitleOnMobile size="sm" />

          <div className="flex items-center gap-gutter-xs sm:gap-gutter-sm shrink-0">
            <button
              type="button"
              onClick={() => router.push('/dashboard')}
              className="dta-press shrink-0 inline-flex items-center justify-center gap-1 px-2.5 sm:px-gutter-md py-1.5 bg-transparent text-light-on-surface dark:text-dark-on-surface border border-transparent hover:border-light-outline dark:hover:border-dark-outline hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high"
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
      <main className="flex-1 flex flex-col">
        <Masthead kicker="Test archive" title="Your Journey So Far.">
          <p>Revisit your saved reports or continue a test in progress.</p>
          {next.waitUntil && (
            <p className="text-body-sm">
              <NextSurveyDate waitUntil={next.waitUntil} remaining={next.remaining} />
            </p>
          )}
        </Masthead>

        <div className="flex-1 max-w-5xl w-full mx-auto px-gutter-md md:px-page-margin py-gutter-lg flex flex-col justify-between gap-4">
          {attempts.length > 0 ? (
            <div className="flex-1 flex flex-col justify-between gap-3">
              <section
                className="relative flex flex-col gap-3.5 lg:gap-3 lg:my-auto"
                aria-label="Test attempts timeline"
              >
                <span className="dta-line-y max-sm:hidden absolute! left-5 top-8 bottom-8" aria-hidden="true" />

                {paginatedAttempts.map((att) => {
                  const isWip = att.status === 'in_progress';
                  const closed = CLOSED[att.status];
                  const countSummary = formatResponseCountSummary(att);
                  const dateStr = <LocalDate iso={att.result ? att.closedAt : att.startedAt} />;

                  // 1. In-Progress Session
                  if (isWip) {
                    return (
                      <div key={att.attemptId} className="relative sm:pl-14">
                        <span className="hidden sm:inline-flex items-center justify-center w-10 h-10 bg-light-milestone dark:bg-dark-milestone text-light-on-milestone dark:text-dark-on-milestone border border-light-outline dark:border-dark-outline absolute left-0 top-6 z-10">
                          <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                            pending
                          </span>
                        </span>

                        <article className="group dta-card-hover bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-4 lg:p-4 flex flex-col gap-2.5">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-mono-md text-light-on-surface dark:text-dark-on-surface">
                                Started {dateStr}
                              </span>
                              <span className="px-3 py-0.5 bg-light-milestone dark:bg-dark-milestone text-light-on-milestone dark:text-dark-on-milestone border border-light-outline dark:border-dark-outline font-label text-label-sm">
                                In Progress
                              </span>
                            </div>

                            <button
                              type="button"
                              onClick={() => router.push(`/survey/${att.attemptId}`)}
                              className="dta-press self-start sm:self-auto shrink-0 inline-flex items-center justify-center gap-gutter-xs px-5 py-2 bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border border-light-outline dark:border-dark-outline"
                            >
                              <span className="font-label text-label-lg">Continue Test</span>
                              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                                play_arrow
                              </span>
                            </button>
                          </div>

                          <div className="flex flex-col gap-1 pt-2.5 border-t border-light-outline-subtle dark:border-dark-outline-subtle">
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
                              Test in progress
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
                        <span className="hidden sm:inline-flex items-center justify-center w-10 h-10 bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface-muted dark:text-dark-on-surface-muted border border-light-outline dark:border-dark-outline absolute left-0 top-6 z-10">
                          <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                            pause_circle
                          </span>
                        </span>

                        <article className="group dta-card-hover bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-4 lg:p-4 flex flex-col gap-2.5">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-mono-md text-light-on-surface dark:text-dark-on-surface">
                                Started {dateStr}
                              </span>
                              <span className="inline-flex items-center gap-1 px-3 py-0.5 bg-light-surface-container-low dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface border border-light-outline dark:border-dark-outline font-label text-label-sm">
                                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                                  stop_circle
                                </span>
                                {closed.label}
                              </span>
                            </div>

                            <span className="self-start sm:self-auto px-3 py-1 bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-subtle dark:border-dark-outline-subtle font-label text-label-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
                              No report generated
                            </span>
                          </div>

                          <div className="flex flex-col gap-1 pt-2.5 border-t border-light-outline-subtle dark:border-dark-outline-subtle">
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
                        className={`hidden sm:inline-flex items-center justify-center w-10 h-10 border border-light-outline dark:border-dark-outline absolute left-0 top-6 z-10 ${
                          isInconclusive
                            ? 'bg-light-milestone dark:bg-dark-milestone text-light-on-milestone dark:text-dark-on-milestone'
                            : 'bg-light-secondary dark:bg-dark-secondary text-light-on-secondary dark:text-dark-on-secondary'
                        }`}
                      >
                        <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                          {isInconclusive ? 'explore' : 'check'}
                        </span>
                      </span>

                      <article className="group dta-card-hover bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-4 lg:p-4 flex flex-col gap-2.5">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-mono-md text-light-on-surface dark:text-dark-on-surface">
                              Finished {dateStr}
                            </span>
                            <span className="px-3 py-0.5 bg-light-secondary dark:bg-dark-secondary text-light-on-secondary dark:text-dark-on-secondary border border-light-outline dark:border-dark-outline font-label text-label-sm">
                              {att.status === 'completed' ? 'Completed' : 'Finished Early'}
                            </span>
                            {/* A survey that was finished early takes no feedback. */}
                            {att.status === 'completed' && (
                              <span
                                className={`inline-flex items-center gap-1 px-3 py-0.5 border border-light-outline dark:border-dark-outline font-label text-label-sm ${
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
                              Test {att.number}
                            </span>
                          </div>

                          <button
                            type="button"
                            onClick={() => router.push(`/results/${att.attemptId}`)}
                            className="dta-press self-start sm:self-auto shrink-0 inline-flex items-center justify-center gap-gutter-xs px-5 py-2 bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface border border-light-outline dark:border-dark-outline"
                          >
                            <span className="font-label text-label-lg">View Results</span>
                            <span
                              className="material-symbols-outlined text-[20px]"
                              aria-hidden="true"
                            >
                              chevron_right
                            </span>
                          </button>
                        </div>

                        <div className="flex flex-col gap-2 pt-2.5 border-t border-light-outline-subtle dark:border-dark-outline-subtle">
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
                                  className="inline-flex items-center gap-2 px-2.5 py-1 bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline"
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
                          )}
                        </div>
                      </article>
                    </div>
                  );
                })}
              </section>

              {/* Pagination Footer */}
              <nav
                className="shrink-0 flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-light-outline-subtle dark:border-dark-outline-subtle"
                aria-label="Test history pagination"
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
                    className="dta-press inline-flex items-center gap-1 px-3.5 py-1.5 bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline font-label text-label-sm disabled:opacity-45 disabled:cursor-not-allowed"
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
                    className="dta-press inline-flex items-center gap-1 px-3.5 py-1.5 bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline font-label text-label-sm disabled:opacity-45 disabled:cursor-not-allowed"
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
              className="lg:my-auto bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-lg lg:p-gutter-xl flex flex-col items-center text-center gap-gutter-md"
              aria-label="No tests yet"
            >
              <Compass className="w-28 h-28" />

              <div className="flex flex-col gap-gutter-xs max-w-md">
                <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                  Your map is ready to be drawn.
                </h2>
                <p className="font-body text-body-md text-light-on-surface-muted dark:text-dark-on-surface-muted">
                  You haven&apos;t taken the Career Compass Test yet. Start your first check-in to explore technology career
                  directions at your own pace.
                </p>
              </div>

              <button
                type="button"
                onClick={() => router.push('/survey/intro')}
                className="group dta-press inline-flex items-center justify-center gap-gutter-sm px-gutter-xl py-3 bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border border-light-outline dark:border-dark-outline"
              >
                <span className="font-label text-label-lg">Start My First Test</span>
                <span
                  className="material-symbols-outlined text-[20px]"
                  aria-hidden="true"
                >
                  arrow_forward
                </span>
              </button>
            </section>
          )}
        </div>
      </main>
    </div>
  );
};
