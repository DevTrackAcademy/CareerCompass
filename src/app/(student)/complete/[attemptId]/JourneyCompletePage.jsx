'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { BrandMark } from '@/src/components/BrandMark';
import { Stroke } from '@/src/components/Hairline';
import { TestChip } from '@/src/components/TestBanner';
import { Masthead } from '@/src/components/Masthead';
import { ThemeToggle } from '@/src/components/ThemeToggle';
import { careerLook } from '@/src/lib/career-look';
import { isTestResult, leadingCareers } from '@/src/lib/result';

const PLATFORMS = [
  {
    type: 'courses',
    tag: '1. LEARN',
    title: 'DTA Courses',
    claim: 'Learn and develop your skills.',
    text: 'Structured learning space to build foundational knowledge across the areas you choose to explore.',
    // Lines of a page
    drawing: ['M1 1H95V63H1Z', 'M1 15H95', 'M13 29H61', 'M13 39H83', 'M13 49H45'],
  },
  {
    type: 'workshops',
    tag: '2. BUILD',
    title: 'DTA Workshops',
    claim: 'Build real-world projects.',
    text: 'Hands-on, project-focused sessions for turning ideas into practical work and seeing how roles feel in practice.',
    // Blocks that stand on each other
    drawing: ['M1 63V33H49V63Z', 'M49 63V33H95V63Z', 'M25 33V1H71V33'],
  },
  {
    type: 'interviewer',
    tag: '3. PRACTISE',
    title: 'DTA AI Interviewer',
    claim: 'Practise and prepare for interviews.',
    text: 'Guided interview practice space for rehearsing explanations and building confidence over time.',
    // A question and its answer
    drawing: ['M1 1H63V33H17L9 41V33H1Z', 'M71 21H95V53H87V61L79 53H33V41', 'M13 13H51', 'M13 21H39'],
  },
];

export const JourneyCompletePage = ({ attemptId, result, feedback }) => {
  const router = useRouter();

  // The directions that the student chose in the feedback, or else the ones the report puts forward.
  const chosenIds = feedback?.preferredCareerIds ?? [];
  const chosen = result.groups.flatMap((group) => group.careers).filter((career) => chosenIds.includes(career.id));
  const activeDirections = chosen.length > 0 ? chosen : leadingCareers(result);
  const isNeutralExploration = activeDirections.length === 0;
  const modeLabel = isNeutralExploration
    ? 'Neutral Career Exploration'
    : `${chosen.length > 0 ? 'Selected' : 'Suggested'} Career Direction${activeDirections.length > 1 ? 's' : ''}`;

  const directionContextText =
    activeDirections.length > 0
      ? activeDirections.map((career) => career.name).join(', ')
      : 'open exploration across technology careers';

  const [previewPlatform, setPreviewPlatform] = useState(null);

  const openPreview = (type) => {
    if (type === 'courses') {
      setPreviewPlatform({
        title: 'DTA Courses',
        tag: '1. LEARN',
        subtitle: isNeutralExploration
          ? 'Structured learning space for exploring technology fundamentals at your own pace.'
          : `Learning space aligned with your exploration focus: ${directionContextText}.`,
        highlights: [
          'Designed to help you build foundational concepts step by step.',
          'Lets you sample different topics before committing deeply to one direction.',
          'Connects directly to hands-on project practice and interview readiness.',
        ],
        note: 'Specific courses and learning tracks are not configured here yet and will appear once linked by DevTrack Academy.',
        accentBg: 'bg-light-secondary text-light-on-secondary',
      });
    } else if (type === 'workshops') {
      setPreviewPlatform({
        title: 'DTA Workshops',
        tag: '2. BUILD',
        subtitle: isNeutralExploration
          ? 'Hands-on project sessions to test which areas feel energizing in practice.'
          : `Project-building space to test real work across: ${directionContextText}.`,
        highlights: [
          'Focuses on building practical artefacts so you can learn by doing.',
          'Helps turn curiosity from the discovery report into real experience.',
          'Offers a low-pressure way to compare how different directions feel day to day.',
        ],
        note: 'Specific workshop schedules and topics are not configured here yet and will appear once announced by DevTrack Academy.',
        accentBg: 'bg-light-milestone text-light-on-milestone',
      });
    } else {
      setPreviewPlatform({
        title: 'DTA AI Interviewer',
        tag: '3. PRACTISE',
        subtitle: isNeutralExploration
          ? 'Guided interview practice space for building communication and problem-solving confidence.'
          : `Interview practice space to prepare alongside: ${directionContextText}.`,
        highlights: [
          'Provides a dedicated space to rehearse explaining ideas clearly.',
          'Supports gradual confidence building as your direction becomes clearer.',
          'Complements learning and project work as you prepare for opportunities.',
        ],
        note: 'Specific interview tracks and practice sessions are not configured here yet and will appear once enabled by DevTrack Academy.',
        accentBg: 'bg-light-tertiary text-light-on-tertiary',
      });
    }
  };

  return (
    <div className="dta-page-transition min-h-(--dta-screen) flex flex-col">
      {/* Compact Top Header */}
      <header className="w-full shrink-0 border-b border-light-outline dark:border-dark-outline bg-light-surface dark:bg-dark-surface">
        <div className="max-w-6xl mx-auto px-gutter-md md:px-page-margin py-2 flex items-center justify-between gap-gutter-md">
          <BrandMark to="/dashboard" hideSubtitleOnMobile size="sm" />
          <ThemeToggle />
        </div>
      </header>

      {/* Main Single-Viewport Completion Stage */}
      <main className="flex-1 flex flex-col">
        <Masthead
          wide
          kicker={
            <>
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-0.5 border border-light-outline dark:border-dark-outline ${
                isNeutralExploration
                  ? 'bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface'
                  : 'bg-light-milestone dark:bg-dark-milestone text-light-on-milestone dark:text-dark-on-milestone'
              }`}
              role="status"
            >
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                {isNeutralExploration ? 'explore' : 'celebration'}
              </span>
              <span className="font-label text-label-sm">
                {isNeutralExploration ? 'Open Exploration' : 'Next Chapter Unlocked'}
              </span>
            </span>
            <span className="font-mono text-[11px] uppercase tracking-wide">
              {modeLabel}
            </span>
            {isTestResult(result) && <TestChip />}
            </>
          }
          title={
            isNeutralExploration
              ? 'Explore technology careers at your own pace.'
              : 'Your directions are ready. Now explore what comes next.'
          }
        >
          {/* Active Selected / Suggested Career Directions (or Neutral State Chip) */}
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            {isNeutralExploration ? (
              <div className="inline-flex items-center gap-2 px-3 py-1 bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline">
                <span className="inline-flex items-center justify-center w-5 h-5 bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline shrink-0">
                  <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                    compass_calibration
                  </span>
                </span>
                <span className="font-body text-[13px] text-light-on-surface dark:text-dark-on-surface">
                  No single direction selected yet—all 16 career directions remain open to explore.
                </span>
              </div>
            ) : (
              activeDirections.slice(0, 5).map((dir) => (
                <div
                  key={dir.id}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline"
                >
                  <span
                    className={`inline-flex items-center justify-center w-5 h-5 border border-light-outline dark:border-dark-outline shrink-0 ${careerLook(dir.id).colorClass}`}
                  >
                    <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                      {careerLook(dir.id).icon}
                    </span>
                  </span>
                  <span className="font-title text-[13.5px] leading-none text-light-on-surface dark:text-dark-on-surface">
                    {dir.name}
                  </span>
                </div>
              ))
            )}
            {!isNeutralExploration && activeDirections.length > 5 && (
              <span className="px-2.5 py-1 bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline font-mono text-[11px]">
                +{activeDirections.length - 5} more
              </span>
            )}
          </div>

          <p className="text-body-sm">
            {isNeutralExploration
              ? 'Because your assessment did not point to one clear recommendation, you can use the DevTrack Academy ecosystem freely to learn fundamentals, try practical builds, and discover what sparks your interest.'
              : 'Discovery is just the first step. Across the DevTrack Academy ecosystem, each platform connects to the next so you can learn concepts, build hands-on work, and practise when ready.'}
          </p>
        </Masthead>

        <div className="flex-1 max-w-6xl w-full mx-auto px-gutter-md md:px-page-margin py-gutter-lg flex flex-col justify-between gap-gutter-lg">
          {/* The three platforms as columns under one line */}
          <section className="my-auto" aria-label="DevTrack Academy ecosystem pathway">
            <span className="dta-line" aria-hidden="true" />
            <div className="grid grid-cols-1 lg:grid-cols-3 border-x border-b border-light-outline dark:border-dark-outline bg-light-surface-container dark:bg-dark-surface-container">
              {PLATFORMS.map(({ type, tag, title, claim, text, drawing }) => (
                <article key={type} className="dta-card-hover p-gutter-md lg:p-gutter-lg flex flex-col gap-gutter-lg not-last:border-b lg:not-last:border-b-0 lg:not-last:border-r border-light-outline dark:border-dark-outline">
                  <div className="flex items-start justify-between gap-gutter-md">
                    <span className="font-mono text-mono-sm">{tag}</span>
                    <svg className="w-24 h-16 shrink-0" viewBox="0 0 96 64" fill="none" aria-hidden="true">
                      {drawing.map((d, i) => (
                        <Stroke key={d} d={d} delay={i * 120} trace={i === 0} />
                      ))}
                    </svg>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <h2 className="font-headline text-headline-md">{title}</h2>
                    <p className="font-title text-[14px] leading-snug">{claim}</p>
                    <p className="font-body text-[13px] leading-[1.4] text-light-on-surface-muted dark:text-dark-on-surface-muted">{text}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openPreview(type)}
                    aria-label={`Explore ${title}`}
                    className="mt-auto dta-press w-full inline-flex items-center justify-between gap-2 px-gutter-md py-2.5 bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border border-light-outline dark:border-dark-outline"
                  >
                    <span className="font-label text-label-lg">Explore</span>
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      arrow_forward
                    </span>
                  </button>
                </article>
              ))}
            </div>
          </section>

          {/* Bottom Action: Confirmation & Navigation */}
          <section className="shrink-0 flex flex-col sm:flex-row items-center justify-between gap-2.5 pt-2 border-t border-light-outline-subtle dark:border-dark-outline-subtle">
            <p className="font-body text-body-sm lg:text-[13.5px] text-light-on-surface-muted dark:text-dark-on-surface-muted text-center sm:text-left">
              {isNeutralExploration || !feedback
                ? 'Your report is saved. You can revisit it in Test History at any time.'
                : 'Your report and your preferences are saved. You can revisit them in Test History at any time.'}
            </p>
            <div className="flex max-[374px]:flex-wrap justify-center items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => router.push(`/results/${attemptId}`)}
                className="dta-press inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-transparent text-light-on-surface dark:text-dark-on-surface border border-light-outline dark:border-dark-outline hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high whitespace-nowrap"
              >
                <span className="font-label text-label-sm">View Report</span>
              </button>
              <button
                type="button"
                onClick={() => router.push('/dashboard')}
                className="group dta-press inline-flex items-center justify-center gap-2 px-5 py-2 bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface border border-light-outline dark:border-dark-outline whitespace-nowrap"
              >
                <span
                  className="material-symbols-outlined text-[18px]"
                  aria-hidden="true"
                >
                  arrow_back
                </span>
                <span className="font-label text-label-lg">Back to Dashboard</span>
              </button>
            </div>
          </section>
        </div>
      </main>

      {/* Interactive Ecosystem Overview Modal (No Unconfigured Programme Claims) */}
      {previewPlatform && (
        <div
          className="fixed inset-0 bg-brand-navy/60 z-50 flex items-center justify-center p-gutter-md"
          onClick={() => setPreviewPlatform(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="ecosystem-preview-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-gutter-lg md:p-gutter-xl flex flex-col gap-gutter-md dta-rule"
          >
            <div className="flex items-center justify-between gap-gutter-sm">
              <span
                className={`px-3 py-0.5 border border-light-outline dark:border-dark-outline font-mono text-mono-sm ${previewPlatform.accentBg}`}
              >
                {previewPlatform.tag}
              </span>
              <button
                type="button"
                onClick={() => setPreviewPlatform(null)}
                aria-label="Close ecosystem overview"
                className="dta-press inline-flex items-center justify-center w-9 h-9 bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline dark:border-dark-outline"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  close
                </span>
              </button>
            </div>

            <div className="flex flex-col gap-gutter-xs">
              <h2
                id="ecosystem-preview-title"
                className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface"
              >
                {previewPlatform.title}
              </h2>
              <p className="font-body text-body-md text-light-on-surface-muted dark:text-dark-on-surface-muted">
                {previewPlatform.subtitle}
              </p>
            </div>

            <ul className="flex flex-col gap-gutter-sm pt-gutter-xs">
              {previewPlatform.highlights.map((h) => (
                <li
                  key={h}
                  className="flex items-start gap-gutter-sm p-3 bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline dark:border-dark-outline"
                >
                  <span
                    className="material-symbols-outlined text-[18px] text-light-primary shrink-0 mt-0.5"
                    aria-hidden="true"
                  >
                    check_circle
                  </span>
                  <span className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">{h}</span>
                </li>
              ))}
            </ul>

            <p className="font-body text-[12.5px] leading-snug text-light-on-surface-muted dark:text-dark-on-surface-muted bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-subtle dark:border-dark-outline-subtle px-3 py-2">
              {previewPlatform.note}
            </p>

            <div className="flex items-center justify-end gap-gutter-sm pt-gutter-xs">
              <button
                type="button"
                onClick={() => setPreviewPlatform(null)}
                className="dta-press px-gutter-lg py-2.5 bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border border-light-outline dark:border-dark-outline font-label text-label-lg"
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
