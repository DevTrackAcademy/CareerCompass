'use client';

import { useRouter } from 'next/navigation';
import { LocalDate } from '@/src/components/LocalDate';
import { NextSurveyDate } from '@/src/components/NextSurveyDate';
import { StudentHeader } from '@/src/components/StudentHeader';
import { TestChip } from '@/src/components/TestBanner';
import { firstNameOf } from '@/src/lib/names';
import { resultTitle } from '@/src/lib/result';

const STAGES = 5;
const STOPPED_EARLY = ' A test you ended early stays in your history.';

/** Below a survey in progress: the latest completed result, which the new survey does not replace, or why there is none. */
function LatestResultRow({ latest, stoppedEarly, onOpen, onHistory }) {
  return (
    <section
      aria-labelledby="latest-result-title"
      className="bg-light-surface-container dark:bg-dark-surface-container border-2 border-light-outline dark:border-dark-outline rounded-xl p-gutter-md md:px-gutter-lg dta-shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md"
    >
      <div className="min-w-0 flex flex-col gap-1">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h2 id="latest-result-title" className="font-mono text-mono-sm uppercase text-light-on-surface-muted dark:text-dark-on-surface-muted">
            Latest completed result
          </h2>
          {latest && (
            <span className="font-mono text-mono-sm text-light-on-surface-muted dark:text-dark-on-surface-muted tabular-nums">
              <LocalDate iso={latest.closedAt} />
            </span>
          )}
          {latest?.result.isTest && <TestChip />}
        </div>
        <p className="font-headline text-title-lg break-words text-light-on-surface dark:text-dark-on-surface">
          {latest ? resultTitle(latest.result.leadingCareers, latest.result.headline) : 'No completed result yet'}
        </p>
        <p className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
          {latest ? 'Your new test does not change this one.' : `Finish your test to see it here.${stoppedEarly ? STOPPED_EARLY : ''}`}
        </p>
      </div>
      {(latest || stoppedEarly) && (
        <button
          type="button"
          onClick={latest ? onOpen : onHistory}
          className="dta-press shrink-0 self-start sm:self-auto inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-2 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface border-2 border-light-outline dark:border-dark-outline dta-shadow-sm font-label text-label-lg"
        >
          {latest ? 'View Latest Results' : 'Open History'}
        </button>
      )}
    </section>
  );
}

/**
 * `active`: the survey in progress. `latest`: the newest completed one, or while the student waits also one that ended
 * early. Either may be null, and one never hides the other. `next`: must the student wait for the next survey?
 * `hasInsights`: while waiting, can stage insights of `latest` be opened? `stoppedEarly`: is there a survey that was ended early? `registrationOpen`: may a new one start?
 */
export const StudentDashboardPage = ({ name, email, active, latest, hasInsights, stoppedEarly, next, maxQuestions, registrationOpen }) => {
  const router = useRouter();
  const session = active?.session;
  const wipPct = session ? Math.min(96, Math.round((session.answered / maxQuestions) * 100)) : 0;
  // Stage 6 holds the engine's closing questions, after the last stage.
  const wipStageLabel = session && (session.question.stage > STAGES ? 'Last questions' : `Stage ${session.question.stage} of ${STAGES}`);
  const leading = latest?.result.leadingCareers ?? [];
  const isWaiting = registrationOpen && !active && next.waitUntil !== null;

  return (
    <div className="dta-page-transition min-h-(--dta-screen) flex flex-col">
      <StudentHeader name={name} email={email} showHistoryButton />

      {/* Main Content — Single-Viewport Minimal Stage (No Discovery Journey section) */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-gutter-md md:px-page-margin py-gutter-lg lg:py-[clamp(14px,2.5dvh,32px)] flex flex-col justify-center gap-gutter-xl lg:gap-[clamp(18px,3dvh,32px)]">
        {/* Personalised Welcome Message */}
        <section className="flex flex-col md:flex-row md:items-end justify-between gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs min-w-0">
            <h1 className="font-display text-display-md-mobile md:text-display-md break-words text-light-on-surface dark:text-dark-on-surface">
              Welcome back, {firstNameOf(name)}!
            </h1>
            <p className="font-body text-body-lg text-light-on-surface-muted dark:text-dark-on-surface-muted max-w-prose">
              {isWaiting ? 'Your personal career discovery space—your results and insights stay open.' : 'Your personal career discovery space—start the Career Compass Test or explore a fresh angle.'}
            </p>
          </div>
          <span
            className="self-start md:self-auto inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-light-tertiary dark:bg-dark-tertiary text-light-on-tertiary dark:text-dark-on-tertiary border-2 border-light-outline dark:border-dark-outline dta-shadow-sm shrink-0"
            role="status"
          >
            <span className="font-label text-label-sm">DevTrack Explorer</span>
          </span>
        </section>

        {/* Primary Action Cards: Take a New Survey + Continue Survey */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg items-stretch" aria-label="Test actions">
          {/* Card 1: Take a New Survey */}
          <article className="dta-card-hover h-full bg-light-primary-container dark:bg-dark-surface-container border-2 border-light-outline dark:border-dark-outline rounded-xl p-gutter-lg dta-shadow-lg flex flex-col justify-between gap-gutter-lg">
            <div className="flex flex-col gap-gutter-md">
              <div className="flex items-start justify-between gap-gutter-md">
                <div className="flex flex-col gap-gutter-xs">
                  <span className="font-mono text-mono-sm text-light-on-primary-container dark:text-dark-on-surface-muted">
                    CAREER DISCOVERY
                  </span>
                  <h2 className="font-headline text-headline-md text-light-on-primary-container dark:text-dark-on-surface">
                    Take the Career Compass Test
                  </h2>
                  <p className="font-body text-body-md text-light-on-primary-container dark:text-dark-on-surface-muted mt-gutter-xs text-pretty">
                    {isWaiting ? (
                      <NextSurveyDate waitUntil={next.waitUntil} remaining={next.remaining} />
                    ) : (
                      `Explore how your curiosity aligns across 16 technology career directions in ${STAGES} adaptive stages.`
                    )}
                  </p>
                </div>

                {/* Playful Compass Geometric Illustration */}
                <div className="shrink-0 w-16 h-16 rounded-lg bg-light-surface-container dark:bg-dark-surface-container-high border-2 border-light-outline dark:border-dark-outline dta-shadow-sm flex items-center justify-center">
                  <svg className="w-12 h-12 dta-float" viewBox="0 0 48 48" fill="none" aria-hidden="true">
                    <circle
                      cx="24"
                      cy="24"
                      r="21.5"
                      className="dta-hairline-orbit stroke-light-outline/25 dark:stroke-dark-outline/40"
                      strokeWidth="1.1"
                      strokeDasharray="3 5"
                    />
                    <circle
                      cx="24"
                      cy="24"
                      r="21.5"
                      pathLength="100"
                      className="dta-hairline-trace-slow stroke-[#FF6B35]"
                      strokeWidth="1.4"
                      strokeLinecap="round"
                    />
                    <circle cx="24" cy="24" r="17" fill="#FFE066" stroke="#1B1F3B" strokeWidth="2.5" />
                    <polygon
                      className="dta-compass-rotate"
                      points="24,11 29,24 24,37 19,24"
                      fill="#FF6B35"
                      stroke="#1B1F3B"
                      strokeWidth="2"
                      strokeLinejoin="round"
                    />
                    <circle cx="24" cy="24" r="3" fill="#FFF8F0" stroke="#1B1F3B" strokeWidth="2" />
                  </svg>
                </div>
              </div>

              {/* Prompts Overview & Survey History Link */}
              <div className="flex flex-wrap items-center justify-between gap-gutter-sm px-gutter-md py-2 rounded-lg bg-light-surface-container dark:bg-dark-surface-container-high border-2 border-light-outline dark:border-dark-outline">
                <span className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface tabular-nums">
                  {registrationOpen && !isWaiting && 'Ready anytime • '}Up to {maxQuestions} adaptive prompts
                </span>
                <button
                  type="button"
                  onClick={() => router.push('/history')}
                  className="py-1 font-label text-label-sm text-light-on-surface dark:text-dark-on-surface underline decoration-2 underline-offset-2 hover:text-light-primary-text dark:hover:text-dark-primary cursor-pointer"
                >
                  View past results →
                </button>
              </div>
            </div>

            <footer className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm sm:gap-gutter-md pt-gutter-md border-t-2 border-light-outline-subtle dark:border-dark-outline-subtle">
              <button
                type="button"
                disabled={Boolean(active) || !registrationOpen || isWaiting}
                onClick={() => router.push('/survey/intro')}
                className="group disabled:opacity-60 disabled:cursor-not-allowed dta-press shrink-0 inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-3 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border-2 border-light-outline dark:border-dark-outline dta-shadow-md"
              >
                <span className="font-label text-label-lg">Take New Test</span>
                <span className="dta-arrow-nudge material-symbols-outlined text-[20px]" aria-hidden="true">
                  arrow_forward
                </span>
              </button>
              <span className="font-mono text-mono-sm text-light-on-primary-container dark:text-dark-on-surface-muted self-center sm:self-auto">
                {!registrationOpen
                  ? 'New tests are closed'
                  : active
                    ? 'Finish your current test first'
                    : isWaiting
                      ? `${next.remaining} left`
                      : next.extra
                        ? 'You may take one extra test now'
                        : 'Saved as you go'}
              </span>
            </footer>
          </article>

          {/* Card 2: Continue Survey (if in-progress) or Latest Results / Quick Start */}
          {active ? (
            <article className="dta-card-hover h-full bg-light-surface-container dark:bg-dark-surface-container border-2 border-light-outline dark:border-dark-outline rounded-xl p-gutter-lg dta-shadow-lg flex flex-col justify-between gap-gutter-lg">
              <div className="flex flex-col gap-gutter-md">
                <div className="flex items-center justify-between gap-gutter-sm">
                  <span className="px-2.5 py-0.5 rounded-full bg-light-milestone dark:bg-dark-milestone text-light-on-milestone dark:text-dark-on-milestone border border-light-outline font-label text-label-sm">
                    In Progress
                  </span>
                  <span className="font-mono text-mono-sm text-light-on-surface-muted dark:text-dark-on-surface-muted tabular-nums">
                    {wipStageLabel} • {session.answered} answered
                  </span>
                </div>

                <div className="flex items-start justify-between gap-gutter-md">
                  <div className="flex flex-col gap-gutter-xs">
                    <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                      Continue Test
                    </h2>
                    <p className="font-body text-body-md text-light-on-surface-muted dark:text-dark-on-surface-muted">
                      {session.question.stageTitle} — question {session.question.position + 1} of up to {maxQuestions}.
                      Started <LocalDate iso={active.startedAt} />.
                    </p>
                  </div>

                  {/* Continuous Progress Radar Illustration */}
                  <div className="shrink-0 w-16 h-16 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-high border-2 border-light-outline dark:border-dark-outline dta-shadow-sm flex items-center justify-center">
                    <svg className="w-12 h-12" viewBox="0 0 48 48" fill="none" aria-hidden="true">
                      <circle
                        cx="24"
                        cy="24"
                        r="21"
                        className="dta-hairline-orbit-rev stroke-light-outline/25 dark:stroke-dark-outline/40"
                        strokeWidth="1.1"
                        strokeDasharray="3 5"
                      />
                      <circle className="dta-pulse-ring" cx="24" cy="24" r="16" stroke="#6EE7B7" strokeWidth="2" />
                      <circle cx="24" cy="24" r="15" fill="#EAF1FF" stroke="#1B1F3B" strokeWidth="2.5" />
                      <circle cx="24" cy="24" r="8" fill="#6EE7B7" stroke="#1B1F3B" strokeWidth="2" />
                      <g className="dta-orbit-radar">
                        <circle cx="24" cy="9" r="3" fill="#FF6B35" stroke="#1B1F3B" strokeWidth="1.8" />
                      </g>
                    </svg>
                  </div>
                </div>

                <div className="flex flex-col gap-gutter-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-label text-label-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
                      Progress
                    </span>
                    <span className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface tabular-nums">
                      {wipPct}%
                    </span>
                  </div>
                  <svg
                    className="w-full h-1.5 pointer-events-none"
                    viewBox="0 0 320 6"
                    preserveAspectRatio="none"
                    fill="none"
                    aria-hidden="true"
                  >
                    <line
                      x1="0"
                      y1="3"
                      x2="320"
                      y2="3"
                      className="dta-hairline-dash-slow stroke-light-outline/20 dark:stroke-dark-outline/30"
                      strokeWidth="1"
                    />
                    <line
                      x1="0"
                      y1="3"
                      x2="320"
                      y2="3"
                      pathLength="100"
                      className="dta-hairline-trace-slow stroke-[#0F9666] dark:stroke-[#6EE7B7]"
                      strokeWidth="1.4"
                      strokeLinecap="round"
                    />
                  </svg>
                  <div className="w-full h-3.5 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low border-2 border-light-outline dark:border-dark-outline overflow-hidden">
                    <div
                      style={{ width: `${wipPct}%` }}
                      className="dta-progress-fill h-full bg-light-secondary dark:bg-dark-secondary border-r-2 border-light-outline dark:border-dark-outline transition-[width] duration-progress-fill ease-progress-fill"
                    />
                  </div>
                </div>
              </div>

              <footer className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm sm:gap-gutter-md pt-gutter-md border-t-2 border-light-outline-subtle dark:border-dark-outline-subtle">
                <button
                  type="button"
                  onClick={() => router.push(`/survey/${active.attemptId}`)}
                  className="group dta-press shrink-0 inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-3 rounded-full bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface border-2 border-light-outline dark:border-dark-outline dta-shadow-md"
                >
                  <span className="font-label text-label-lg">Resume Test</span>
                  <span className="dta-play-pulse material-symbols-outlined text-[20px]" aria-hidden="true">
                    play_arrow
                  </span>
                </button>
                {session.question.stage > 1 ? (
                  <button
                    type="button"
                    onClick={() => router.push(`/survey/${active.attemptId}/insights`)}
                    className="py-1 font-label text-label-sm text-light-on-surface dark:text-dark-on-surface underline decoration-2 underline-offset-2 self-center sm:self-auto cursor-pointer"
                  >
                    Stage insights so far
                  </button>
                ) : (
                  <span className="font-mono text-mono-sm text-light-on-surface-muted dark:text-dark-on-surface-muted self-center sm:self-auto">
                    Your answers are saved
                  </span>
                )}
              </footer>
            </article>
          ) : latest ? (
            <article className="dta-card-hover h-full bg-light-surface-container dark:bg-dark-surface-container border-2 border-light-outline dark:border-dark-outline rounded-xl p-gutter-lg dta-shadow-lg flex flex-col justify-between gap-gutter-lg">
              <div className="flex flex-col gap-gutter-md">
                <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                  <div className="flex flex-wrap items-center gap-gutter-sm">
                    <span className="px-2.5 py-0.5 rounded-full bg-light-secondary dark:bg-dark-secondary text-light-on-secondary dark:text-dark-on-secondary border border-light-outline font-label text-label-sm">
                      {latest.status === 'completed' ? 'Latest completed result' : 'Finished early'}
                    </span>
                    {latest.result.isTest && <TestChip />}
                  </div>
                  <span className="font-mono text-mono-sm text-light-on-surface-muted dark:text-dark-on-surface-muted tabular-nums">
                    <LocalDate iso={latest.closedAt} />
                  </span>
                </div>

                <div className="flex items-start justify-between gap-gutter-md">
                  <div className="flex flex-col gap-gutter-xs">
                    <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                      {resultTitle(leading, latest.result.headline)}
                    </h2>
                    <p className="font-body text-body-md text-light-on-surface-muted dark:text-dark-on-surface-muted">
                      See which answers led there, how all 16 career directions compare, and small things to try next.
                    </p>
                  </div>

                  {/* Gently animated Match Target Illustration */}
                  <div className="shrink-0 w-14 h-14 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-high border-2 border-light-outline dark:border-dark-outline dta-shadow-sm flex items-center justify-center">
                    <svg className="w-11 h-11" viewBox="0 0 36 36" fill="none" aria-hidden="true">
                      <circle
                        cx="18"
                        cy="18"
                        r="16"
                        className="dta-hairline-orbit stroke-light-outline/25 dark:stroke-dark-outline/40"
                        strokeWidth="1"
                        strokeDasharray="2.5 4"
                      />
                      <circle
                        cx="18"
                        cy="18"
                        r="16"
                        pathLength="100"
                        className="dta-hairline-trace-slow stroke-[#0F9666] dark:stroke-[#6EE7B7]"
                        strokeWidth="1.3"
                        strokeLinecap="round"
                      />
                      <circle className="dta-pulse-ring" cx="18" cy="18" r="13.5" stroke="#6EE7B7" strokeWidth="1.6" />
                      <g className="dta-float-alt">
                        <circle cx="18" cy="18" r="11" fill="#6EE7B7" stroke="#1B1F3B" strokeWidth="2.2" />
                        <circle
                          cx="18"
                          cy="18"
                          r="5"
                          fill="#FFE066"
                          stroke="#1B1F3B"
                          strokeWidth="2"
                          className="dta-node-pulse"
                        />
                      </g>
                    </svg>
                  </div>
                </div>

                <div className="flex flex-wrap gap-gutter-xs">
                  {leading.slice(0, 4).map((career) => (
                    <span
                      key={career.id}
                      className="px-2.5 py-1 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-label text-label-sm"
                    >
                      {career.name}
                    </span>
                  ))}
                </div>
              </div>

              <footer className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm sm:gap-gutter-md pt-gutter-md border-t-2 border-light-outline-subtle dark:border-dark-outline-subtle">
                <button
                  type="button"
                  onClick={() => router.push(`/results/${latest.attemptId}`)}
                  className="group dta-press shrink-0 inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-3 rounded-full bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface border-2 border-light-outline dark:border-dark-outline dta-shadow-md"
                >
                  <span className="font-label text-label-lg">View Latest Results</span>
                  <span
                    className="material-symbols-outlined text-[20px] transition-transform duration-150 group-hover:translate-x-1"
                    aria-hidden="true"
                  >
                    arrow_forward
                  </span>
                </button>
                {hasInsights ? (
                  <button
                    type="button"
                    onClick={() => router.push(`/survey/${latest.attemptId}/insights`)}
                    className="py-1 font-label text-label-sm text-light-on-surface dark:text-dark-on-surface underline decoration-2 underline-offset-2 self-center sm:self-auto cursor-pointer"
                  >
                    Stage insights
                  </button>
                ) : (
                  <span className="font-mono text-mono-sm text-light-on-surface-muted dark:text-dark-on-surface-muted self-center sm:self-auto">
                    {latest.questionsSeen} {latest.questionsSeen === 1 ? 'question' : 'questions'}
                  </span>
                )}
              </footer>
            </article>
          ) : (
            <article className="dta-card-hover h-full bg-light-surface-container dark:bg-dark-surface-container border-2 border-light-outline dark:border-dark-outline rounded-xl p-gutter-lg dta-shadow-lg flex flex-col justify-between gap-gutter-lg">
              <div className="flex flex-col gap-gutter-md">
                <div className="flex items-center justify-between gap-gutter-sm">
                  <span className="px-2.5 py-0.5 rounded-full bg-light-milestone dark:bg-dark-milestone text-light-on-milestone dark:text-dark-on-milestone border border-light-outline font-label text-label-sm">
                    Ready to Begin
                  </span>
                  <span className="font-mono text-mono-sm text-light-on-surface-muted dark:text-dark-on-surface-muted tabular-nums">
                    {STAGES} adaptive stages
                  </span>
                </div>

                <div className="flex items-start justify-between gap-gutter-md">
                  <div className="flex flex-col gap-gutter-xs">
                    <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                      Your Discovery Roadmap
                    </h2>
                    <p className="font-body text-body-md text-light-on-surface-muted dark:text-dark-on-surface-muted">
                      {stoppedEarly && 'You have no completed result yet. '}Preview the {STAGES} adaptive stages before jumping in.
                      Your answers are saved, so you can stop and come back later.{stoppedEarly && STOPPED_EARLY}
                    </p>
                  </div>

                  <div className="shrink-0 w-16 h-16 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-high border-2 border-light-outline dark:border-dark-outline dta-shadow-sm flex items-center justify-center">
                    <svg className="w-11 h-11" viewBox="0 0 48 48" fill="none" aria-hidden="true">
                      <path
                        className="dta-path-line"
                        d="M10 34 C18 34, 20 14, 38 14"
                        stroke="#FF6B35"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                      />
                      <path
                        d="M10 34 C18 34, 20 14, 38 14"
                        pathLength="100"
                        className="dta-hairline-trace stroke-[#FFE066]"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                      />
                      <circle
                        cx="38"
                        cy="14"
                        r="8"
                        className="dta-hairline-orbit stroke-light-outline/25 dark:stroke-dark-outline/40"
                        strokeWidth="1"
                        strokeDasharray="2 3"
                      />
                      <circle
                        className="dta-float"
                        cx="10"
                        cy="34"
                        r="4.5"
                        fill="#FFE066"
                        stroke="#1B1F3B"
                        strokeWidth="2"
                      />
                      <circle
                        className="dta-float-alt dta-loop-delay-1"
                        cx="24"
                        cy="24"
                        r="4.5"
                        fill="#4EA8FF"
                        stroke="#1B1F3B"
                        strokeWidth="2"
                      />
                      <circle
                        className="dta-node-pulse"
                        cx="38"
                        cy="14"
                        r="5"
                        fill="#6EE7B7"
                        stroke="#1B1F3B"
                        strokeWidth="2"
                      />
                    </svg>
                  </div>
                </div>

                <div className="flex flex-col gap-gutter-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-label text-label-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
                      Progress
                    </span>
                    <span className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface tabular-nums">
                      0%
                    </span>
                  </div>
                  <div className="w-full h-3.5 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low border-2 border-light-outline dark:border-dark-outline overflow-hidden" />
                </div>
              </div>

              <footer className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm sm:gap-gutter-md pt-gutter-md border-t-2 border-light-outline-subtle dark:border-dark-outline-subtle">
                <button
                  type="button"
                  onClick={() => router.push('/survey/intro')}
                  className="dta-press shrink-0 inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-3 rounded-full bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface border-2 border-light-outline dark:border-dark-outline dta-shadow-md transition-transform duration-button-press ease-button-press"
                >
                  <span className="font-label text-label-lg">Preview Stages</span>
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    explore
                  </span>
                </button>
                <span className="font-mono text-mono-sm text-light-on-surface-muted dark:text-dark-on-surface-muted self-center sm:self-auto tabular-nums">
                  Up to {maxQuestions} questions
                </span>
              </footer>
            </article>
          )}
        </section>

        {active && (
          <LatestResultRow
            latest={latest}
            stoppedEarly={stoppedEarly}
            onOpen={() => router.push(`/results/${latest.attemptId}`)}
            onHistory={() => router.push('/history')}
          />
        )}
      </main>
    </div>
  );
};
