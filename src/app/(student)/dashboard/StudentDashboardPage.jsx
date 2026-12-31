'use client';

import { useRouter } from 'next/navigation';
import { Compass, Progress } from '@/src/components/Hairline';
import { LocalDate } from '@/src/components/LocalDate';
import { Masthead } from '@/src/components/Masthead';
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
      className="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-md md:px-gutter-lg flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md"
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
          className="dta-press shrink-0 self-start sm:self-auto inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-2 bg-light-surface-container-low dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface border border-light-outline dark:border-dark-outline font-label text-label-lg"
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
      <main className="flex-1 flex flex-col">
        <Masthead
          kicker="DevTrack Explorer"
          title={`Welcome back, ${firstNameOf(name)}!`}
        >
          <p>
            {isWaiting ? 'Your personal career discovery space—your results and insights stay open.' : 'Your personal career discovery space—start the Career Compass Test or explore a fresh angle.'}
          </p>
        </Masthead>

        <div className="flex-1 max-w-5xl w-full mx-auto px-gutter-md md:px-page-margin py-gutter-lg md:py-gutter-xl flex flex-col gap-gutter-xl">
          {/* Primary Action Cards: Take a New Survey + Continue Survey */}
          <section className="grid grid-cols-1 md:grid-cols-2 items-stretch" aria-label="Test actions">
            {/* Card 1: Take a New Survey */}
            <article className="dta-card-hover h-full bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-lg flex flex-col justify-between gap-gutter-lg">
              <div className="flex flex-col gap-gutter-md">
                <div className="flex items-start justify-between gap-gutter-md">
                  <div className="flex flex-col gap-gutter-xs">
                    <span className="font-mono text-mono-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
                      CAREER DISCOVERY
                    </span>
                    <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                      Take the Career Compass Test
                    </h2>
                    <p className="font-body text-body-md text-light-on-surface-muted dark:text-dark-on-surface-muted mt-gutter-xs text-pretty">
                      {isWaiting ? (
                        <NextSurveyDate waitUntil={next.waitUntil} remaining={next.remaining} />
                      ) : (
                        `Explore how your curiosity aligns across 16 technology career directions in ${STAGES} adaptive stages.`
                      )}
                    </p>
                  </div>

                  <Compass />
                </div>

                {/* Prompts Overview & Survey History Link */}
                <div className="flex flex-wrap items-center justify-between gap-gutter-sm px-gutter-md py-2 bg-light-surface-container dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline">
                  <span className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface tabular-nums">
                    {registrationOpen && !isWaiting && 'Ready anytime • '}Up to {maxQuestions} adaptive prompts
                  </span>
                  <button
                    type="button"
                    onClick={() => router.push('/history')}
                    className="py-1 font-label text-label-sm text-light-on-surface dark:text-dark-on-surface underline decoration-1 underline-offset-2 hover:text-light-primary-text dark:hover:text-dark-primary cursor-pointer"
                  >
                    View past results →
                  </button>
                </div>
              </div>

              <footer className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm sm:gap-gutter-md pt-gutter-md border-t border-light-outline-subtle dark:border-dark-outline-subtle">
                <button
                  type="button"
                  disabled={Boolean(active) || !registrationOpen || isWaiting}
                  onClick={() => router.push('/survey/intro')}
                  className="group disabled:opacity-60 disabled:cursor-not-allowed dta-press shrink-0 inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-3 bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border border-light-outline dark:border-dark-outline"
                >
                  <span className="font-label text-label-lg">Take New Test</span>
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    arrow_forward
                  </span>
                </button>
                <span className="font-mono text-mono-sm text-light-on-surface-muted dark:text-dark-on-surface-muted self-center sm:self-auto">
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
              <article className="dta-card-hover h-full max-md:-mt-px md:-ml-px bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-lg flex flex-col justify-between gap-gutter-lg">
                <div className="flex flex-col gap-gutter-md">
                  <div className="flex items-center justify-between gap-gutter-sm">
                    <span className="px-2.5 py-0.5 bg-light-milestone dark:bg-dark-milestone text-light-on-milestone dark:text-dark-on-milestone border border-light-outline dark:border-dark-outline font-label text-label-sm">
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
                    <Progress value={wipPct} />
                  </div>
                </div>

                <footer className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm sm:gap-gutter-md pt-gutter-md border-t border-light-outline-subtle dark:border-dark-outline-subtle">
                  <button
                    type="button"
                    onClick={() => router.push(`/survey/${active.attemptId}`)}
                    className="group dta-press shrink-0 inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-3 bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface border border-light-outline dark:border-dark-outline"
                  >
                    <span className="font-label text-label-lg">Resume Test</span>
                    <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                      play_arrow
                    </span>
                  </button>
                  {session.question.stage > 1 ? (
                    <button
                      type="button"
                      onClick={() => router.push(`/survey/${active.attemptId}/insights`)}
                      className="py-1 font-label text-label-sm text-light-on-surface dark:text-dark-on-surface underline decoration-1 underline-offset-2 self-center sm:self-auto cursor-pointer"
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
              <article className="dta-card-hover h-full max-md:-mt-px md:-ml-px bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-lg flex flex-col justify-between gap-gutter-lg">
                <div className="flex flex-col gap-gutter-md">
                  <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                    <div className="flex flex-wrap items-center gap-gutter-sm">
                      <span className="px-2.5 py-0.5 bg-light-secondary dark:bg-dark-secondary text-light-on-secondary dark:text-dark-on-secondary border border-light-outline dark:border-dark-outline font-label text-label-sm">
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
                  </div>

                  <div className="flex flex-wrap gap-gutter-xs">
                    {leading.slice(0, 4).map((career) => (
                      <span
                        key={career.id}
                        className="px-2.5 py-1 bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-label text-label-sm"
                      >
                        {career.name}
                      </span>
                    ))}
                  </div>
                </div>

                <footer className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm sm:gap-gutter-md pt-gutter-md border-t border-light-outline-subtle dark:border-dark-outline-subtle">
                  <button
                    type="button"
                    onClick={() => router.push(`/results/${latest.attemptId}`)}
                    className="group dta-press shrink-0 inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-3 bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface border border-light-outline dark:border-dark-outline"
                  >
                    <span className="font-label text-label-lg">View Latest Results</span>
                    <span
                      className="material-symbols-outlined text-[20px]"
                      aria-hidden="true"
                    >
                      arrow_forward
                    </span>
                  </button>
                  {hasInsights ? (
                    <button
                      type="button"
                      onClick={() => router.push(`/survey/${latest.attemptId}/insights`)}
                      className="py-1 font-label text-label-sm text-light-on-surface dark:text-dark-on-surface underline decoration-1 underline-offset-2 self-center sm:self-auto cursor-pointer"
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
              <article className="dta-card-hover h-full max-md:-mt-px md:-ml-px bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-lg flex flex-col justify-between gap-gutter-lg">
                <div className="flex flex-col gap-gutter-md">
                  <div className="flex items-center justify-between gap-gutter-sm">
                    <span className="px-2.5 py-0.5 bg-light-milestone dark:bg-dark-milestone text-light-on-milestone dark:text-dark-on-milestone border border-light-outline dark:border-dark-outline font-label text-label-sm">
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
                    <Progress value={0} />
                  </div>
                </div>

                <footer className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm sm:gap-gutter-md pt-gutter-md border-t border-light-outline-subtle dark:border-dark-outline-subtle">
                  <button
                    type="button"
                    onClick={() => router.push('/survey/intro')}
                    className="dta-press shrink-0 inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-3 bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface border border-light-outline dark:border-dark-outline"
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
        </div>
      </main>
    </div>
  );
};
