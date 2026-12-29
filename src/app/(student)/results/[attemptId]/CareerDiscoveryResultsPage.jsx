'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { BrandMark } from '@/src/components/BrandMark';
import { LEVELS, LevelPill } from '@/src/components/LevelPill';
import { TestNote } from '@/src/components/TestBanner';
import { ThemeToggle } from '@/src/components/ThemeToggle';
import { careerLook } from '@/src/lib/career-look';
import { isTestResult, leadingGroups, resultTitle } from '@/src/lib/result';

const STEP_META = {
  1: { label: 'Your Career Directions', icon: 'explore' },
  2: { label: 'Understand Yourself', icon: 'person_search' },
  3: { label: 'Explore Career Directions', icon: 'view_agenda' },
};

const CAREERS_PER_PAGE = 5;

const fromArea = ({ name, statusText, note, level }) => ({ label: name, note: note ? `${statusText}. ${note}` : statusText, level });
/** The notes are null when the questions have changed since the survey, because their words are not kept. */
const fromAnswers = (notes) => ({
  entries: (notes ?? []).map(({ text, answer }) => ({ label: text, note: answer })),
  empty: notes === null ? 'The questions have changed since you took this survey, so these notes cannot be shown any more.' : undefined,
});
/** Only interests carry a level. In the other parts "higher" would wrongly sound better than "lower". */
const withoutLevel = ({ level: _, ...entry }) => entry;

/** Arranges the engine's result for page 2. All statuses and notes are the engine's words. */
const selfProfile = (result) => [
  {
    key: 'interests',
    title: 'Interests',
    icon: 'lightbulb',
    contextBadge: 'Decides the groups',
    summary: 'Your answers by kind of work. Only these answers decide where a career direction appears.',
    entries: [
      ...result.areas.map(fromArea),
      ...result.exploreNext.map((text) => ({ label: 'Worth a second look', note: text })),
    ],
  },
  {
    key: 'thinking',
    title: 'Thinking preferences',
    icon: 'psychology',
    contextBadge: 'Notes for you',
    summary: 'How you like to think. These notes never change a group.',
    entries: result.thinking.map(fromArea).map(withoutLevel),
  },
  {
    key: 'work_style',
    title: 'Work-style preferences',
    icon: 'groups',
    contextBadge: 'Notes for you',
    summary: 'How you like to work. These notes never change a group.',
    entries: result.workStyle.map(fromArea).map(withoutLevel),
  },
  {
    key: 'learning',
    title: 'Learning willingness',
    icon: 'school',
    contextBadge: 'Notes for you',
    summary: 'For your information only. Not used for any result.',
    ...fromAnswers(result.learning),
  },
  {
    key: 'experience',
    title: 'Previous experience',
    icon: 'history_edu',
    contextBadge: 'Notes for you',
    summary: 'For your information only. Not used for any result.',
    ...fromAnswers(result.experience),
  },
];

const BoxTitle = ({ children }) => (
  <span className="font-mono text-[10.5px] uppercase tracking-wider text-light-on-surface-muted dark:text-dark-on-surface-muted">
    {children}
  </span>
);

const BulletList = ({ items, icon = 'info' }) => (
  <ul className="flex flex-col gap-1 font-body text-[12.5px] leading-snug text-light-on-surface dark:text-dark-on-surface">
    {items.map((item) => (
      <li key={item} className="flex items-start gap-2">
        <span
          className="material-symbols-outlined text-[14px] shrink-0 mt-0.5 text-light-on-surface-muted dark:text-dark-on-surface-muted"
          aria-hidden="true"
        >
          {icon}
        </span>
        <span>{item}</span>
      </li>
    ))}
  </ul>
);

/**
 * Shows the engine's saved result. Groups, their order, names and wording come from it unchanged. `hasInsights`: can the
 * insights after each stage still be opened? `takesFeedback`: a survey that was finished early goes on without feedback.
 */
export const CareerDiscoveryResultsPage = ({ attemptId, result, hasInsights, takesFeedback }) => {
  const router = useRouter();
  const leading = leadingGroups(result).flatMap((group) => group.careers.map((career) => ({ ...career, group })));
  const profile = selfProfile(result);
  const isTest = isTestResult(result);

  const [step, setStep] = useState(1);
  const [transitionMode, setTransitionMode] = useState('initial');
  const [activeDimKey, setActiveDimKey] = useState('interests');
  const [activeGroupId, setActiveGroupId] = useState(result.groups[0].id);
  const [selectedCareerId, setSelectedCareerId] = useState(result.groups[0].careers[0].id);
  const [careerPage, setCareerPage] = useState(0);

  const handleSelectGroup = (group) => {
    setActiveGroupId(group.id);
    setCareerPage(0);
    setSelectedCareerId(group.careers[0].id);
  };

  const goToStep = (nextStep) => {
    if (nextStep === step) return;
    setTransitionMode(nextStep > step ? 'next' : 'prev');
    setStep(nextStep);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const activeDimension = profile.find((d) => d.key === activeDimKey);
  const activeGroup = result.groups.find((group) => group.id === activeGroupId);
  const careerPageCount = Math.ceil(activeGroup.careers.length / CAREERS_PER_PAGE);
  const paginatedGroupCareers = activeGroup.careers.slice(careerPage * CAREERS_PER_PAGE, (careerPage + 1) * CAREERS_PER_PAGE);
  const selectedCareer = activeGroup.careers.find((career) => career.id === selectedCareerId);

  const stepAnimClass =
    transitionMode === 'next' ? 'dta-step-forward' : transitionMode === 'prev' ? 'dta-step-backward' : 'dta-reveal';

  const focusRingClass =
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary focus-visible:ring-offset-2 focus-visible:ring-offset-light-surface dark:focus-visible:ring-offset-dark-surface';

  return (
    <div className="dta-page-transition min-h-(--dta-screen) flex flex-col">
      {/* Compact Top Header */}
      <header className="w-full shrink-0 border-b-2 border-light-outline dark:border-dark-outline bg-light-surface dark:bg-dark-surface">
        <div className="max-w-6xl mx-auto px-gutter-md md:px-page-margin py-2 flex items-center justify-between gap-gutter-md">
          <BrandMark to="/dashboard" hideSubtitleOnMobile size="sm" />
          <div className="flex items-center gap-gutter-sm">
            {isTest && (
              <span className="hidden min-[375px]:inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border font-mono text-[10.5px] bg-light-surface-container-low dark:bg-dark-surface-container border-light-outline dark:border-dark-outline text-light-on-surface-muted dark:text-dark-on-surface-muted">
                Test Report
              </span>
            )}
            <span
              className="hidden md:inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-light-secondary dark:bg-dark-secondary text-light-on-secondary dark:text-dark-on-secondary border-2 border-light-outline dark:border-dark-outline dta-shadow-sm"
              role="status"
            >
              <span className="font-label text-label-sm">Descriptive Report</span>
            </span>
            <ThemeToggle />
          </div>
        </div>
      </header>

      {/* Main Single-Viewport Three-Step Results Stage */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-gutter-md md:px-page-margin py-2.5 lg:py-[clamp(8px,1.5dvh,16px)] flex flex-col justify-between gap-2.5 lg:gap-[clamp(8px,1.4dvh,14px)]">
        {/* Compact Three-Step Results Progress Indicator */}
        <section className="shrink-0 flex flex-wrap items-center justify-between gap-2" aria-label="Results progress">
          <span
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-light-milestone dark:bg-dark-milestone text-light-on-milestone dark:text-dark-on-milestone border-2 border-light-outline dark:border-dark-outline dta-shadow-sm"
            role="status"
          >
            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
              {STEP_META[step].icon}
            </span>
            <span className="font-label text-label-sm">
              {step}. {STEP_META[step].label}
            </span>
          </span>

          <div className="flex items-center gap-2.5">
            <div className="flex items-center gap-1.5" role="tablist" aria-label="Results screens">
              {[1, 2, 3].map((num) => (
                <button
                  key={num}
                  type="button"
                  role="tab"
                  aria-selected={step === num}
                  aria-label={`Page ${num}: ${STEP_META[num].label}`}
                  onClick={() => goToStep(num)}
                  className={`dta-press px-2.5 py-0.5 rounded-full border-2 border-light-outline dark:border-dark-outline font-mono text-[11px] font-bold transition-colors duration-150 ${focusRingClass} ${
                    step === num
                      ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary dta-shadow-sm'
                      : 'bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-muted dark:text-dark-on-surface-muted'
                  }`}
                >
                  {num}
                </button>
              ))}
            </div>

            <div
              className="w-20 sm:w-28 h-2.5 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low border-2 border-light-outline dark:border-dark-outline overflow-hidden"
              aria-hidden="true"
            >
              <div
                style={{ width: `${(step / 3) * 100}%` }}
                className="dta-progress-fill h-full bg-light-primary dark:bg-dark-primary transition-[width] duration-progress-fill ease-progress-fill"
              />
            </div>

            <span className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface tabular-nums whitespace-nowrap">
              {step} of 3
            </span>
          </div>
        </section>

        {/* Step Content Area */}
        {step === 1 && (
          <div
            key="results-step-1"
            className={`my-auto flex flex-col gap-3 lg:gap-[clamp(10px,1.6dvh,16px)] ${stepAnimClass}`}
          >
            {/* Page 1 Heading */}
            <section className="flex flex-col gap-1">
              <h1 className="font-display text-[24px] leading-[1.12] sm:text-[30px] lg:text-[clamp(1.6rem,2.3vw,2.2rem)] text-light-on-surface dark:text-dark-on-surface text-balance">
                What your answers point to today
              </h1>
              <p className="font-body text-body-sm lg:text-[14.5px] lg:leading-[1.45] text-light-on-surface-muted dark:text-dark-on-surface-muted max-w-3xl text-pretty">
                Based on {result.interestAnswered} {result.interestAnswered === 1 ? 'answer' : 'answers'} about kinds of
                work. Within each group the directions are in alphabetical order, not ranked.{' '}
                {hasInsights && (
                  <Link href={`/survey/${attemptId}/insights`} prefetch={false} className={`underline decoration-2 underline-offset-2 text-light-on-surface dark:text-dark-on-surface rounded-sm ${focusRingClass}`}>
                    See the insights after each stage
                  </Link>
                )}
              </p>
            </section>

            {isTest && (
              <TestNote>
                {result.draftQuestionsShown} of the {result.questionsSeen} questions were drafts that no expert has reviewed. Do
                not use this report to choose a career.
              </TestNote>
            )}

            {/* Primary Card: the directions the engine puts forward, or its reason for putting none forward */}
            {leading.length === 0 ? (
              <article className="bg-light-milestone/35 dark:bg-dark-surface-container border-2 border-light-outline dark:border-dark-outline rounded-xl p-4 sm:p-5 lg:p-6 dta-shadow-lg flex flex-col gap-4">
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                  <div className="flex flex-col gap-2 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-3 py-0.5 rounded-full bg-light-milestone dark:bg-dark-milestone text-light-on-milestone dark:text-dark-on-milestone border-2 border-light-outline dark:border-dark-outline font-label text-label-sm">
                        {result.ended === 'stopped_early' ? 'Finished Early' : 'Open Exploration'}
                      </span>
                      <span className="font-mono text-[11px] text-light-on-surface-muted dark:text-dark-on-surface-muted">
                        NO LEADING RECOMMENDATION SHOWN
                      </span>
                    </div>

                    <h2 className="font-headline text-[22px] sm:text-[26px] leading-tight text-light-on-surface dark:text-dark-on-surface">
                      {result.headline?.title ?? 'No direction stands out yet'}
                    </h2>

                    <p className="font-body text-body-md text-light-on-surface-muted dark:text-dark-on-surface-muted max-w-2xl text-pretty">
                      {result.headline?.text ??
                        'That is a normal result. The groups on page 3 show where your answers do and do not point so far.'}
                    </p>
                  </div>

                  {/* Retained 2D Orbiting Compass Illustration */}
                  <div className="shrink-0 self-start">
                    <div className="w-20 h-20 rounded-xl bg-light-surface-container dark:bg-dark-surface-container-high border-2 border-light-outline dark:border-dark-outline dta-shadow-md flex items-center justify-center">
                      <svg className="w-16 h-16" viewBox="0 0 64 64" fill="none" aria-hidden="true">
                        <circle className="dta-pulse-ring" cx="32" cy="32" r="19" stroke="#FFE066" strokeWidth="2" />
                        <g className="dta-orbit-slow">
                          <circle
                            cx="32"
                            cy="32"
                            r="27"
                            className="stroke-light-outline/25 dark:stroke-dark-outline/35"
                            strokeWidth="1.2"
                            strokeDasharray="3 4"
                          />
                          <circle cx="10" cy="14" r="3" fill="#6EE7B7" stroke="#1B1F3B" strokeWidth="1.7" />
                          <circle cx="52" cy="50" r="3" fill="#4EA8FF" stroke="#1B1F3B" strokeWidth="1.7" />
                        </g>
                        <g className="dta-float">
                          <circle cx="32" cy="32" r="17" fill="#FFE066" stroke="#1B1F3B" strokeWidth="2.6" />
                          <polygon
                            className="dta-compass-needle"
                            points="32,19 37,32 32,45 27,32"
                            fill="#FF6B35"
                            stroke="#1B1F3B"
                            strokeWidth="2"
                            strokeLinejoin="round"
                          />
                          <circle cx="32" cy="32" r="3.2" fill="#FFF8F0" stroke="#1B1F3B" strokeWidth="1.6" />
                        </g>
                      </svg>
                    </div>
                  </div>
                </div>

                {result.headline?.findings.length > 0 && <BulletList items={result.headline.findings} />}
              </article>
            ) : (
              <article className="bg-light-primary-container dark:bg-dark-surface-container border-2 border-light-outline dark:border-dark-outline rounded-xl p-4 sm:p-5 dta-shadow-lg flex flex-col gap-3.5">
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                  <div className="flex flex-col gap-2 flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-3 py-0.5 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border-2 border-light-outline dark:border-dark-outline font-label text-label-sm">
                        {leading.length > 1 ? 'Multiple Leading Directions' : 'Leading Career Direction'}
                      </span>
                      {result.ended === 'stopped_early' && (
                        <span className="px-2.5 py-0.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface border border-light-outline dark:border-dark-outline font-mono text-[10.5px]">
                          Finished Early
                        </span>
                      )}
                    </div>

                    <h2 className="font-display text-[22px] leading-[1.15] sm:text-[28px] text-light-on-primary-container dark:text-dark-on-surface">
                      {resultTitle(leading)}
                    </h2>

                    {/* With leading directions the engine's headline, if any, says how tentative they are. */}
                    {[result.headline && `${result.headline.title}. ${result.headline.text}`, ...result.sharedAnswers].filter(Boolean).map((text) => (
                      <p
                        key={text}
                        className="font-body text-body-sm text-light-on-primary-container dark:text-dark-on-surface-muted max-w-2xl text-pretty"
                      >
                        {text}
                      </p>
                    ))}
                    {result.headline?.findings.length > 0 && <BulletList items={result.headline.findings} />}
                  </div>

                  {/* Retained 2D Orbiting Geometric Badge Illustration */}
                  <div className="shrink-0 self-start hidden sm:block">
                    <div className="w-20 h-20 rounded-xl bg-light-surface-container dark:bg-dark-surface-container-high border-2 border-light-outline dark:border-dark-outline dta-shadow-md flex items-center justify-center">
                      <svg className="w-16 h-16" viewBox="0 0 64 64" fill="none" aria-hidden="true">
                        <circle className="dta-pulse-ring" cx="32" cy="32" r="19" stroke="#FF6B35" strokeWidth="2" />
                        <g className="dta-orbit-slow">
                          <circle
                            cx="32"
                            cy="32"
                            r="27"
                            className="stroke-light-outline/25 dark:stroke-dark-outline/35"
                            strokeWidth="1.2"
                            strokeDasharray="3 4"
                          />
                          <circle cx="10" cy="14" r="3.4" fill="#6EE7B7" stroke="#1B1F3B" strokeWidth="1.8" />
                          <rect
                            x="50"
                            y="10"
                            width="6.5"
                            height="6.5"
                            rx="1.5"
                            fill="#4EA8FF"
                            stroke="#1B1F3B"
                            strokeWidth="1.8"
                            transform="rotate(15 53 13)"
                          />
                          <circle cx="52" cy="51" r="3" fill="#FF5C7A" stroke="#1B1F3B" strokeWidth="1.8" />
                        </g>
                        <g className="dta-orbit-reverse">
                          <circle
                            cx="32"
                            cy="32"
                            r="22"
                            className="stroke-light-outline/20 dark:stroke-dark-outline/30"
                            strokeWidth="1"
                            strokeDasharray="2 4"
                          />
                          <circle cx="32" cy="6" r="2.6" fill="#FFE066" stroke="#1B1F3B" strokeWidth="1.6" />
                          <circle cx="10" cy="48" r="2.4" fill="#FF6B35" stroke="#1B1F3B" strokeWidth="1.5" />
                        </g>
                        <g className="dta-float">
                          <circle cx="32" cy="32" r="17" fill="#FFE066" stroke="#1B1F3B" strokeWidth="2.8" />
                          <rect
                            x="23"
                            y="23"
                            width="18"
                            height="18"
                            rx="4.5"
                            fill="#FF6B35"
                            stroke="#1B1F3B"
                            strokeWidth="2.2"
                          />
                          <circle cx="32" cy="32" r="3.8" fill="#FFF8F0" stroke="#1B1F3B" strokeWidth="1.8" />
                        </g>
                      </svg>
                    </div>
                  </div>
                </div>

                {/* Hairline Connector: Evidence -> Leading Career Direction(s) */}
                <svg
                  className="hidden sm:block w-full h-3 pointer-events-none"
                  viewBox="0 0 640 12"
                  preserveAspectRatio="none"
                  fill="none"
                  aria-hidden="true"
                >
                  <path
                    d="M16 6 H624"
                    className="dta-hairline-dash stroke-light-outline/30 dark:stroke-dark-outline/35"
                    strokeWidth="1.3"
                  />
                  <path
                    d="M16 6 H624"
                    pathLength="100"
                    className="dta-hairline-trace stroke-[#DF460E] dark:stroke-[#FF6B35]"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                  />
                  <circle cx="16" cy="6" r="2.5" className="fill-[#DF460E] dark:fill-[#FF6B35]" />
                  <circle cx="624" cy="6" r="2.5" className="fill-[#1272D9] dark:fill-[#4EA8FF]" />
                </svg>

                {/* Leading Direction Cards (no forced single winner) */}
                <div className={`grid grid-cols-1 gap-3 ${leading.length > 1 ? 'md:grid-cols-2' : ''}`}>
                  {leading.map((career) => (
                    <div
                      key={career.id}
                      className="p-3.5 rounded-lg bg-light-surface-container dark:bg-dark-surface-container-high border-2 border-light-outline dark:border-dark-outline dta-shadow-sm flex flex-col gap-2"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`inline-flex items-center justify-center w-8 h-8 rounded-md border-2 border-light-outline shrink-0 ${careerLook(career.id).colorClass}`}
                        >
                          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                            {careerLook(career.id).icon}
                          </span>
                        </span>
                        <h3 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                          {career.name}
                        </h3>
                      </div>
                      <p className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">
                        <strong className="font-title">{career.group.title}.</strong> {career.group.meaning}
                      </p>
                      <BulletList items={career.reasons} icon="fiber_manual_record" />
                    </div>
                  ))}
                </div>
              </article>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <section className="p-3 rounded-lg bg-light-surface-container dark:bg-dark-surface-container border-2 border-light-outline dark:border-dark-outline flex flex-col gap-1.5">
                <BoxTitle>Please keep in mind</BoxTitle>
                <p className="font-body text-[12.5px] leading-snug text-light-on-surface dark:text-dark-on-surface">
                  {result.limitations}
                </p>
              </section>
              <section className="p-3 rounded-lg bg-light-surface-container dark:bg-dark-surface-container border-2 border-light-outline dark:border-dark-outline flex flex-col gap-1.5">
                <BoxTitle>What to do next</BoxTitle>
                <BulletList items={result.nextSteps} icon="arrow_right_alt" />
              </section>
            </div>
          </div>
        )}

        {step === 2 && (
          <div
            key="results-step-2"
            className={`my-auto flex flex-col gap-2.5 lg:gap-[clamp(8px,1.4dvh,14px)] ${stepAnimClass}`}
          >
            {/* Page 2 Heading */}
            <section className="flex flex-col gap-1">
              <h1 className="font-display text-[24px] leading-[1.12] sm:text-[28px] lg:text-[clamp(1.5rem,2.1vw,1.95rem)] text-light-on-surface dark:text-dark-on-surface text-balance">
                Understand yourself.
              </h1>
              <p className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted max-w-3xl">
                Descriptive labels across five dimensions—no numerical strength bars, ability ratings, or career
                suitability scores.
              </p>
            </section>

            {/* Legend for the interest labels */}
            <div className="flex flex-wrap items-center gap-1.5" aria-label="Labels for your interests">
              {Object.keys(LEVELS).map((level) => (
                <LevelPill key={level} level={level} />
              ))}
            </div>

            {/* 5 Dimension Selector (Left) + Hairline Connection + Detail Panel (Right) */}
            <section className="relative grid grid-cols-1 lg:grid-cols-12 gap-3 lg:gap-4 items-stretch">
              <svg
                className="hidden lg:block absolute inset-0 w-full h-full pointer-events-none z-0"
                viewBox="0 0 1000 320"
                preserveAspectRatio="none"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M396 160 H428"
                  className="dta-hairline-dash stroke-light-outline/30 dark:stroke-dark-outline/40"
                  strokeWidth="1.6"
                />
                <path
                  d="M396 160 H428"
                  pathLength="100"
                  className="dta-hairline-trace stroke-[#4EA8FF]"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </svg>

              {/* Left: All 5 Required Dimensions Always Visible */}
              <div
                className="relative z-10 lg:col-span-5 flex flex-col gap-2"
                role="tablist"
                aria-label="Self-understanding dimensions"
              >
                {profile.map((dim) => {
                  const isActive = dim.key === activeDimension.key;
                  return (
                    <button
                      key={dim.key}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => setActiveDimKey(dim.key)}
                      className={`dta-press text-left p-3 rounded-lg border-2 flex items-center justify-between gap-2.5 transition-colors duration-150 ${focusRingClass} ${
                        isActive
                          ? 'bg-light-primary-container dark:bg-dark-surface-container-high border-light-outline dark:border-dark-outline dta-shadow-md'
                          : 'bg-light-surface-container dark:bg-dark-surface-container border-light-outline dark:border-dark-outline dta-shadow-sm hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`inline-flex items-center justify-center w-8 h-8 rounded-md border-2 border-light-outline shrink-0 ${
                            dim.key !== 'interests'
                              ? 'bg-light-tertiary text-light-on-tertiary'
                              : 'bg-light-milestone text-light-on-milestone'
                          }`}
                        >
                          <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                            {dim.icon}
                          </span>
                        </span>
                        <div className="flex flex-col min-w-0">
                          <span className="font-title text-[14.5px] leading-tight text-light-on-surface dark:text-dark-on-surface">
                            {dim.title}
                          </span>
                          <span className="font-mono text-[10.5px] text-light-on-surface-muted dark:text-dark-on-surface-muted">
                            {dim.contextBadge}
                          </span>
                        </div>
                      </div>
                      <span className="font-mono text-[11px] text-light-on-surface-muted dark:text-dark-on-surface-muted tabular-nums shrink-0">
                        {dim.entries.length} {dim.entries.length === 1 ? 'note' : 'notes'}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Right: Active Dimension Detail Panel */}
              <div
                key={activeDimension.key}
                className="relative z-10 lg:col-span-7 bg-light-surface-container dark:bg-dark-surface-container border-2 border-light-outline dark:border-dark-outline rounded-xl p-4 lg:p-5 dta-shadow-md flex flex-col gap-3 dta-reveal"
                role="tabpanel"
              >
                <div className="flex flex-wrap items-start justify-between gap-2 pb-2.5 border-b-2 border-light-outline-subtle dark:border-dark-outline-subtle">
                  <div className="flex flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-headline text-[20px] leading-tight text-light-on-surface dark:text-dark-on-surface">
                        {activeDimension.title}
                      </h2>
                      <span className="px-2 py-0.5 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline font-mono text-[10.5px]">
                        {activeDimension.contextBadge}
                      </span>
                    </div>
                    <p className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
                      {activeDimension.summary}
                    </p>
                  </div>
                </div>

                {activeDimension.key !== 'interests' && (
                  <div className="px-3 py-2 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline dark:border-dark-outline flex items-center gap-2">
                    <span
                      className="material-symbols-outlined text-[16px] text-light-on-surface-muted dark:text-dark-tertiary shrink-0"
                      aria-hidden="true"
                    >
                      info
                    </span>
                    <span className="font-body text-[12.5px] text-light-on-surface dark:text-dark-on-surface">
                      Shared strictly as <strong className="font-title">descriptive context</strong>
                      —not measured technical ability or a career suitability score.
                    </span>
                  </div>
                )}

                <div
                  tabIndex={0}
                  role="group"
                  aria-label={activeDimension.title}
                  className="flex flex-col gap-2.5 overflow-y-auto lg:max-h-[clamp(220px,38dvh,380px)] pr-0.5"
                >
                  {activeDimension.entries.length === 0 && (
                    <p className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
                      {activeDimension.empty ?? 'You have not answered a question about this yet.'}
                    </p>
                  )}
                  {activeDimension.entries.map((entry) => (
                    <article
                      key={`${entry.label} ${entry.note}`}
                      className="p-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-high border-2 border-light-outline dark:border-dark-outline flex flex-col gap-1.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="font-title text-[14.5px] text-light-on-surface dark:text-dark-on-surface">
                          {entry.label}
                        </h3>
                        {entry.level && <LevelPill level={entry.level} />}
                      </div>
                      {/* Not when the label beside the name already says the same. */}
                      {entry.note.toLowerCase() !== LEVELS[entry.level]?.label.toLowerCase() && (
                        <p className="font-body text-[13px] leading-snug text-light-on-surface-muted dark:text-dark-on-surface-muted">
                          {entry.note}
                        </p>
                      )}
                    </article>
                  ))}
                </div>
              </div>
            </section>
          </div>
        )}

        {step === 3 && (
          <div
            key="results-step-3"
            className={`my-auto flex flex-col gap-2.5 lg:gap-[clamp(8px,1.3dvh,12px)] ${stepAnimClass}`}
          >
            {/* Page 3 Heading */}
            <section className="flex flex-wrap items-end justify-between gap-2">
              <div className="flex flex-col gap-0.5">
                <h1 className="font-display text-[22px] leading-[1.12] sm:text-[26px] lg:text-[clamp(1.45rem,2vw,1.85rem)] text-light-on-surface dark:text-dark-on-surface">
                  Explore career directions.
                </h1>
                <p className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
                  All 16 technology career directions, in alphabetical order inside each group—no rankings.
                </p>
              </div>
              <span className="font-mono text-[11px] text-light-on-surface-muted dark:text-dark-on-surface-muted tabular-nums">
                {result.groups.length} {result.groups.length === 1 ? 'group' : 'groups'}
              </span>
            </section>

            {/* One tab for each group in the result */}
            <div
              className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-1.5"
              role="tablist"
              aria-label="Career direction groups"
            >
              {result.groups.map((grp) => {
                const isActive = grp.id === activeGroupId;
                const count = grp.careers.length;
                return (
                  <button
                    key={grp.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => handleSelectGroup(grp)}
                    className={`dta-press text-left px-2.5 py-2 rounded-lg border-2 flex flex-col justify-between gap-1 transition-colors duration-150 ${focusRingClass} ${
                      isActive
                        ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border-light-outline dark:border-dark-outline dta-shadow-sm'
                        : 'bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface border-light-outline dark:border-dark-outline hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high'
                    }`}
                  >
                    <span className="font-title text-[11.5px] leading-tight">{grp.title}</span>
                    <span
                      className={`font-mono text-[10.5px] tabular-nums ${
                        isActive
                          ? 'text-light-on-primary/90 dark:text-dark-on-primary/90'
                          : 'text-light-on-surface-muted dark:text-dark-on-surface-muted'
                      }`}
                    >
                      {count} {count === 1 ? 'career' : 'careers'}
                    </span>
                  </button>
                );
              })}
            </div>

            <p className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">
              {activeGroup.meaning} {activeGroup.nextStep}
            </p>

            {/* Alphabetical Career List (Left) + Animated Hairline Connector + Selected Career Detail (Right) */}
            <section className="relative grid grid-cols-1 lg:grid-cols-12 gap-3 lg:gap-4 items-stretch">
              <svg
                className="hidden lg:block absolute inset-0 w-full h-full pointer-events-none z-0"
                viewBox="0 0 1000 320"
                preserveAspectRatio="none"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M396 150 H428"
                  className="dta-hairline-dash stroke-light-outline/30 dark:stroke-dark-outline/40"
                  strokeWidth="1.6"
                />
                <path
                  d="M396 150 H428"
                  pathLength="100"
                  className="dta-hairline-trace stroke-[#FF6B35]"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </svg>

              {/* Left: Alphabetically Listed Career Cards */}
              <div className="relative z-10 lg:col-span-5 bg-light-surface-container dark:bg-dark-surface-container border-2 border-light-outline dark:border-dark-outline rounded-xl p-3 dta-shadow-md flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-light-outline-subtle dark:border-dark-outline-subtle">
                  <span className="font-mono text-[10.5px] uppercase tracking-wider text-light-on-surface-muted dark:text-dark-on-surface-muted">
                    Alphabetical List (A–Z)
                  </span>
                  <span className="font-mono text-[10.5px] text-light-on-surface-muted dark:text-dark-on-surface-muted tabular-nums">
                    {activeGroup.careers.length} shown
                  </span>
                </div>

                <div className="flex-1 flex flex-col justify-between gap-2">
                  <div className="flex flex-col gap-1.5">
                    {paginatedGroupCareers.map((career) => {
                      const isSelected = selectedCareer.id === career.id;
                      return (
                        <button
                          key={career.id}
                          type="button"
                          aria-pressed={isSelected}
                          onClick={() => setSelectedCareerId(career.id)}
                          className={`dta-press text-left px-3 py-2 rounded-lg border-2 flex items-center justify-between gap-2 transition-colors duration-150 ${focusRingClass} ${
                            isSelected
                              ? 'bg-light-primary-container dark:bg-dark-primary-container border-light-primary dark:border-dark-primary'
                              : 'bg-light-surface-container-low dark:bg-dark-surface-container-low border-light-outline dark:border-dark-outline hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className={`inline-flex items-center justify-center w-7 h-7 rounded-sm border border-light-outline shrink-0 ${careerLook(career.id).colorClass}`}
                            >
                              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                                {careerLook(career.id).icon}
                              </span>
                            </span>
                            <span className="font-title text-[13.5px] leading-tight text-light-on-surface dark:text-dark-on-surface truncate">
                              {career.name}
                            </span>
                          </div>
                          <span
                            className="material-symbols-outlined text-[16px] shrink-0 text-light-on-surface-muted dark:text-dark-on-surface-muted"
                            aria-hidden="true"
                          >
                            chevron_right
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {careerPageCount > 1 && (
                    <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-light-outline-subtle dark:border-dark-outline-subtle">
                      <button
                        type="button"
                        disabled={careerPage === 0}
                        onClick={() => setCareerPage((p) => p - 1)}
                        className={`dta-press px-2.5 py-1 rounded-sm border border-light-outline dark:border-dark-outline font-mono text-[10.5px] disabled:opacity-40 disabled:cursor-not-allowed bg-light-surface-container-low dark:bg-dark-surface-container-high ${focusRingClass}`}
                      >
                        ← Prev
                      </button>
                      <span className="font-mono text-[10.5px] text-light-on-surface-muted dark:text-dark-on-surface-muted tabular-nums">
                        Page {careerPage + 1} of {careerPageCount}
                      </span>
                      <button
                        type="button"
                        disabled={careerPage >= careerPageCount - 1}
                        onClick={() => setCareerPage((p) => p + 1)}
                        className={`dta-press px-2.5 py-1 rounded-sm border border-light-outline dark:border-dark-outline font-mono text-[10.5px] disabled:opacity-40 disabled:cursor-not-allowed bg-light-surface-container-low dark:bg-dark-surface-container-high ${focusRingClass}`}
                      >
                        Next →
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Right: Detailed Explanation, Evidence & Exploration Activities */}
              <div className="relative z-10 lg:col-span-7 bg-light-surface-container dark:bg-dark-surface-container border-2 border-light-outline dark:border-dark-outline rounded-xl p-4 dta-shadow-md flex flex-col justify-between gap-2.5">
                <div key={selectedCareer.id} className="flex flex-col gap-2.5 dta-reveal">
                  <div className="flex items-center gap-2.5 min-w-0 pb-2 border-b-2 border-light-outline-subtle dark:border-dark-outline-subtle">
                    <span
                      className={`inline-flex items-center justify-center w-9 h-9 rounded-md border-2 border-light-outline shrink-0 ${careerLook(selectedCareer.id).colorClass}`}
                    >
                      <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
                        {careerLook(selectedCareer.id).icon}
                      </span>
                    </span>
                    <div className="flex flex-col min-w-0">
                      <h2 className="font-headline text-[19px] leading-tight text-light-on-surface dark:text-dark-on-surface">
                        {selectedCareer.name}
                      </h2>
                      <span className="font-mono text-[10.5px] text-light-on-surface-muted dark:text-dark-on-surface-muted">
                        {activeGroup.title}
                      </span>
                    </div>
                  </div>

                  <p className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">
                    {selectedCareer.description}
                  </p>

                  <div className="p-2.5 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline flex flex-col gap-1">
                    <BoxTitle>Why it appears here</BoxTitle>
                    <BulletList items={selectedCareer.reasons} icon="fiber_manual_record" />
                    {selectedCareer.howFirm.length > 0 && (
                      <>
                        <BoxTitle>How firm this is</BoxTitle>
                        <BulletList items={selectedCareer.howFirm} />
                      </>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="flex flex-col gap-1">
                      <BoxTitle>How it differs</BoxTitle>
                      <BulletList
                        items={[
                          selectedCareer.distinction,
                          ...selectedCareer.notes,
                          ...(selectedCareer.sharesAnswersWith.length > 0
                            ? [`Uses the same answers as ${selectedCareer.sharesAnswersWith.join(', ')}, so this version cannot tell them apart.`]
                            : []),
                        ]}
                        icon="call_split"
                      />
                    </div>
                    {selectedCareer.tryThis && (
                      <div className="flex flex-col gap-1">
                        <BoxTitle>Something small to try</BoxTitle>
                        <BulletList items={[selectedCareer.tryThis]} icon="explore" />
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </section>
          </div>
        )}

        {/* Persistent Bottom Navigation Bar */}
        <section className="shrink-0 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-2.5 pt-2.5 border-t-2 border-light-outline-subtle dark:border-dark-outline-subtle">
          <button
            type="button"
            onClick={() => (step === 1 ? router.push('/dashboard') : goToStep(step - 1))}
            className={`group dta-press shrink-0 inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface border-2 border-light-outline dark:border-dark-outline dta-shadow-md whitespace-nowrap ${focusRingClass}`}
          >
            <span
              className="material-symbols-outlined text-[18px] transition-transform duration-150 group-hover:-translate-x-0.5"
              aria-hidden="true"
            >
              arrow_back
            </span>
            <span className="font-label text-label-lg">{step === 1 ? 'Back to Dashboard' : 'Previous'}</span>
          </button>

          <button
            type="button"
            onClick={() => (step < 3 ? goToStep(step + 1) : router.push(`/${takesFeedback ? 'feedback' : 'complete'}/${attemptId}`))}
            className={`group dta-press shrink-0 inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border-2 border-light-outline dark:border-dark-outline dta-shadow-md whitespace-nowrap ${focusRingClass}`}
          >
            <span className="font-label text-label-lg">{step < 3 ? 'Continue' : takesFeedback ? 'Continue to Feedback' : 'Continue to Next Steps'}</span>
            <span
              className="material-symbols-outlined text-[18px] transition-transform duration-150 group-hover:translate-x-1"
              aria-hidden="true"
            >
              arrow_forward
            </span>
          </button>
        </section>
      </main>
    </div>
  );
};
