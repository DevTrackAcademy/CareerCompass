'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { BrandMark } from '@/src/components/BrandMark';
import { Progress, Working } from '@/src/components/Hairline';
import { Masthead } from '@/src/components/Masthead';
import { TestNote } from '@/src/components/TestBanner';
import { ThemeToggle } from '@/src/components/ThemeToggle';
import { startSurvey } from '@/src/lib/assessment-client';

const STAGES = [
  {
    key: 'discover',
    step: 1,
    title: 'Discover Your Interests',
    copy: 'Share what naturally catches your attention—from shaping visual experiences to solving puzzles behind the scenes.',
  },
  {
    key: 'style',
    step: 2,
    title: 'Understand Your Working Style',
    copy: 'Reflect on how you prefer to collaborate, learn, and make decisions when tackling open-ended problems.',
  },
  {
    key: 'explore',
    step: 3,
    title: 'Explore Further',
    copy: 'Dive into adaptive follow-up prompts that may adjust based on your previous responses across up to 50 questions.',
  },
  {
    key: 'refine',
    step: 4,
    title: 'Refine Your Direction',
    copy: 'Compare closer-fit themes and use Skip or "Not tried yet" anytime—there are no right or wrong preferences.',
  },
  {
    key: 'connect',
    step: 5,
    title: 'Connect the Dots',
    copy: 'Review descriptive direction groups across 16 technology career directions to guide what you explore next.',
  },
];

const REASSURANCES = [
  {
    icon: 'code_off',
    text: 'No programming needed',
  },
  {
    icon: 'sentiment_satisfied',
    text: 'No right or wrong preferences',
  },
  {
    icon: 'alt_route',
    text: 'Up to 50 adaptive questions',
  },
];

/** `cooldownDays` is the wait afterwards. */
export const SurveyIntroPage = ({ cooldownDays }) => {
  const router = useRouter();
  const [activeStage, setActiveStage] = useState('discover');
  const [isLaunching, setIsLaunching] = useState(false);
  const [message, setMessage] = useState('');

  const activeIndex = STAGES.findIndex((s) => s.key === activeStage);
  const currentStage = STAGES[activeIndex] || STAGES[0];

  const handleStartJourney = async () => {
    if (isLaunching) return;
    setMessage('');
    setIsLaunching(true);
    // The server returns the survey in progress if there is one, so a repeated click cannot start two.
    const { data, error } = await startSurvey();
    if (data) {
      router.push(`/survey/${data.attemptId}`);
      return;
    }
    setIsLaunching(false);
    setMessage(error.message);
    // The notice changed, or a survey ended in another window, after this page was opened. The server now shows that instead.
    if (error.code === 'CONSENT_REQUIRED' || error.code === 'SURVEY_COOLDOWN') router.refresh();
  };

  return (
    <div className="dta-page-transition min-h-(--dta-screen) flex flex-col">
      {/* Compact Top Header */}
      <header className="w-full shrink-0 border-b border-light-outline dark:border-dark-outline bg-light-surface dark:bg-dark-surface">
        <div className="max-w-5xl mx-auto px-gutter-md md:px-page-margin py-2 flex items-center justify-between gap-gutter-md">
          <BrandMark to="/dashboard" hideSubtitleOnMobile size="sm" />

          <div className="flex items-center gap-gutter-md">
            <span className="hidden sm:inline font-mono text-mono-sm text-light-on-surface-muted dark:text-dark-on-surface-muted whitespace-nowrap">
              5 stages · up to 50 questions
            </span>
            <ThemeToggle />
          </div>
        </div>
      </header>

      {/* Main Single-Viewport Desktop Stage */}
      <main className="flex-1 flex flex-col">
        <Masthead kicker="Career Compass Test" title="Ready to discover your path?">
          <p>
            Explore up to 50 questions across 5 stages. Later questions may depend on your previous responses, no
            programming knowledge is required, and there are no right or wrong preferences.
          </p>
        </Masthead>

        <div className="flex-1 max-w-5xl w-full mx-auto px-gutter-md md:px-page-margin py-gutter-md md:py-gutter-lg flex flex-col gap-gutter-md lg:gap-gutter-lg">
          <ul className="grid grid-cols-1 sm:grid-cols-3 border-b border-light-outline dark:border-dark-outline">
            {REASSURANCES.map((item) => (
              <li
                key={item.text}
                className="flex items-center gap-2 py-2.5 sm:not-first:pl-gutter-md not-last:border-b sm:not-last:border-b-0 sm:not-last:border-r border-light-outline dark:border-dark-outline font-body text-body-sm"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  {item.icon}
                </span>
                {item.text}
              </li>
            ))}
          </ul>

          {/* The five stages under one line, which is thick up to the chosen stage */}
          <section className="flex flex-col gap-3" aria-label="Test journey stages">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-headline text-title-lg">Five-Stage Discovery Journey</h2>
              <span className="font-mono text-mono-sm text-light-on-surface-muted dark:text-dark-on-surface-muted tabular-nums">
                Stage {activeIndex + 1} of {STAGES.length}
              </span>
            </div>

            <div>
              <Progress value={((activeIndex + 1) / STAGES.length) * 100} />
              <div className="grid grid-cols-1 md:grid-cols-5 border-x border-b border-light-outline dark:border-dark-outline" role="tablist" aria-label="Journey stages">
                {STAGES.map((stage) => {
                  const isActive = stage.key === activeStage;
                  return (
                    <button
                      key={stage.key}
                      type="button"
                      role="tab"
                      id={`stage-${stage.key}`}
                      aria-selected={isActive}
                      aria-controls="stage-text"
                      onClick={() => setActiveStage(stage.key)}
                      className={`dta-press text-left p-3 flex md:flex-col items-center md:items-start md:justify-between gap-3 md:min-h-32 not-last:border-b md:not-last:border-b-0 md:not-last:border-r border-light-outline dark:border-dark-outline focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-light-primary ${
                        isActive
                          ? 'bg-light-secondary dark:bg-dark-secondary text-light-on-secondary dark:text-dark-on-secondary'
                          : 'bg-light-surface-container dark:bg-dark-surface-container'
                      }`}
                    >
                      <span className="dta-headline text-[32px] md:text-[56px]">{stage.step}</span>
                      <span className="font-title text-[13.5px] leading-tight">{stage.title}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <p id="stage-text" role="tabpanel" aria-labelledby={`stage-${currentStage.key}`} className="min-h-[60px] md:min-h-10 font-body text-body-sm">
              {currentStage.copy}
            </p>
          </section>

          {/* What the student should know before the first question */}
          <section className="shrink-0 flex flex-col gap-1.5" aria-label="Before you start">
            <TestNote>No expert has reviewed the questions yet. The results are not career advice.</TestNote>
            {cooldownDays > 0 && (
              <p className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
                Take your time: you can pause and come back within 30 days. Once this test ends, also when you finish it early, your next one can start {cooldownDays} {cooldownDays === 1 ? 'day' : 'days'} later.
              </p>
            )}
            {message && (
              <p role="alert" className="font-body text-body-sm font-bold text-light-error dark:text-dark-error">
                {message}
              </p>
            )}
          </section>

          {/* Always-Visible Persistent Action Bar */}
          <section className="shrink-0 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
            <button
              type="button"
              onClick={() => router.push('/dashboard')}
              className="dta-press shrink-0 inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface border border-light-outline dark:border-dark-outline whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                arrow_back
              </span>
              <span className="font-label text-label-lg">Back to Dashboard</span>
            </button>

            <button
              type="button"
              onClick={handleStartJourney}
              disabled={isLaunching}
              className="dta-press shrink-0 inline-flex items-center justify-center gap-2 px-7 py-2.5 bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border border-light-outline dark:border-dark-outline whitespace-nowrap disabled:cursor-wait"
            >
              <span className="font-label text-label-lg">{isLaunching ? 'Launching...' : 'Start My Journey'}</span>
              {isLaunching ? (
                <Working />
              ) : (
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  arrow_forward
                </span>
              )}
            </button>
          </section>
        </div>
      </main>
    </div>
  );
};
