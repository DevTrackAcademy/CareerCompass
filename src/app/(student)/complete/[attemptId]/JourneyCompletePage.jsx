'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { BrandMark } from '@/src/components/BrandMark';
import { TestChip } from '@/src/components/TestBanner';
import { ThemeToggle } from '@/src/components/ThemeToggle';
import { careerLook } from '@/src/lib/career-look';
import { isTestResult, leadingCareers } from '@/src/lib/result';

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
      <header className="w-full shrink-0 border-b-2 border-light-outline dark:border-dark-outline bg-light-surface dark:bg-dark-surface">
        <div className="max-w-6xl mx-auto px-gutter-md md:px-page-margin py-2 flex items-center justify-between gap-gutter-md">
          <BrandMark to="/dashboard" hideSubtitleOnMobile size="sm" />
          <ThemeToggle />
        </div>
      </header>

      {/* Main Single-Viewport Completion Stage */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-gutter-md md:px-page-margin py-3 lg:py-[clamp(8px,1.5dvh,18px)] flex flex-col justify-between gap-2.5 lg:gap-[clamp(8px,1.3dvh,14px)]">
        {/* Compact Celebration / Exploration Header */}
        <section className="shrink-0 flex flex-col items-start gap-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full border-2 border-light-outline dark:border-dark-outline dta-shadow-sm ${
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
            <span className="font-mono text-[11px] text-light-on-surface-muted dark:text-dark-on-surface-muted uppercase tracking-wide">
              {modeLabel}
            </span>
            {isTestResult(result) && <TestChip />}
          </div>

          <h1 className="font-display text-[24px] leading-[1.12] sm:text-[30px] lg:text-[clamp(1.65rem,2.3vw,2.25rem)] text-light-on-surface dark:text-dark-on-surface text-balance">
            {isNeutralExploration
              ? 'Explore technology careers at your own pace.'
              : 'Your directions are ready. Now explore what comes next.'}
          </h1>

          {/* Active Selected / Suggested Career Directions (or Neutral State Chip) */}
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            {isNeutralExploration ? (
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-light-surface-container dark:bg-dark-surface-container border-2 border-light-outline dark:border-dark-outline dta-shadow-sm">
                <span className="inline-flex items-center justify-center w-5 h-5 rounded-sm bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline shrink-0">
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
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-light-surface-container dark:bg-dark-surface-container border-2 border-light-outline dark:border-dark-outline dta-shadow-sm"
                >
                  <span
                    className={`inline-flex items-center justify-center w-5 h-5 rounded-sm border border-light-outline shrink-0 ${careerLook(dir.id).colorClass}`}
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
              <span className="px-2.5 py-1 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline font-mono text-[11px]">
                +{activeDirections.length - 5} more
              </span>
            )}
          </div>

          <p className="font-body text-body-sm lg:text-[14px] lg:leading-[1.38] text-light-on-surface-muted dark:text-dark-on-surface-muted max-w-3xl text-pretty">
            {isNeutralExploration
              ? 'Because your assessment did not point to one clear recommendation, you can use the DevTrack Academy ecosystem freely to learn fundamentals, try practical builds, and discover what sparks your interest.'
              : 'Discovery is just the first step. Across the DevTrack Academy ecosystem, each platform connects to the next so you can learn concepts, build hands-on work, and practise when ready.'}
          </p>
        </section>

        {/* Visual Journey Pathway Connecting the Three Platforms */}
        <section className="my-auto flex flex-col gap-2 lg:gap-2" aria-label="DevTrack Academy ecosystem pathway">
          {/* Animated Connector Bar (Desktop) */}
          <div className="hidden lg:flex flex-col px-20">
            <div className="flex items-center justify-between">
              <span className="px-2.5 py-0.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container border-2 border-light-outline dark:border-dark-outline font-mono text-[11px] font-bold whitespace-nowrap shrink-0">
                1. LEARN
              </span>
              <svg
                className="flex-1 h-4 mx-3"
                viewBox="0 0 200 16"
                fill="none"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                <path
                  id="eco-path-1"
                  className="dta-path-line"
                  d="M0 8 L200 8"
                  stroke="#FF6B35"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                />
                <path
                  d="M0 8 L200 8"
                  pathLength="100"
                  className="dta-hairline-trace stroke-[#FFE066]"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                />
                <circle className="dta-motion-el" r="4" fill="#FF6B35" stroke="#1B1F3B" strokeWidth="1.5">
                  <animateMotion dur="2.2s" repeatCount="indefinite">
                    <mpath href="#eco-path-1" />
                  </animateMotion>
                </circle>
              </svg>
              <span className="px-2.5 py-0.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container border-2 border-light-outline dark:border-dark-outline font-mono text-[11px] font-bold whitespace-nowrap shrink-0">
                2. BUILD
              </span>
              <svg
                className="flex-1 h-4 mx-3"
                viewBox="0 0 200 16"
                fill="none"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                <path
                  id="eco-path-2"
                  className="dta-path-line"
                  d="M0 8 L200 8"
                  stroke="#4EA8FF"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                />
                <path
                  d="M0 8 L200 8"
                  pathLength="100"
                  style={{ animationDelay: '0.8s' }}
                  className="dta-hairline-trace stroke-[#6EE7B7]"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                />
                <circle className="dta-motion-el" r="4" fill="#4EA8FF" stroke="#1B1F3B" strokeWidth="1.5">
                  <animateMotion dur="2.2s" begin="0.7s" repeatCount="indefinite">
                    <mpath href="#eco-path-2" />
                  </animateMotion>
                </circle>
              </svg>
              <span className="px-2.5 py-0.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container border-2 border-light-outline dark:border-dark-outline font-mono text-[11px] font-bold whitespace-nowrap shrink-0">
                3. PRACTISE
              </span>
            </div>

            {/* Subtle 1.2px Vertical Stems Linking Each Stage Pill to Its Offering Card */}
            <div className="grid grid-cols-3 gap-5 h-3 pointer-events-none" aria-hidden="true">
              <div className="flex justify-center">
                <svg className="w-4 h-full" viewBox="0 0 16 12" fill="none">
                  <line
                    x1="8"
                    y1="0"
                    x2="8"
                    y2="12"
                    className="dta-hairline-dash stroke-[#0F9666] dark:stroke-[#6EE7B7]"
                    strokeWidth="1.3"
                  />
                </svg>
              </div>
              <div className="flex justify-center">
                <svg className="w-4 h-full" viewBox="0 0 16 12" fill="none">
                  <line
                    x1="8"
                    y1="0"
                    x2="8"
                    y2="12"
                    className="dta-hairline-dash stroke-[#DF460E] dark:stroke-[#FF6B35]"
                    strokeWidth="1.3"
                  />
                </svg>
              </div>
              <div className="flex justify-center">
                <svg className="w-4 h-full" viewBox="0 0 16 12" fill="none">
                  <line
                    x1="8"
                    y1="0"
                    x2="8"
                    y2="12"
                    className="dta-hairline-dash stroke-[#1272D9] dark:stroke-[#4EA8FF]"
                    strokeWidth="1.3"
                  />
                </svg>
              </div>
            </div>
          </div>

          {/* Three Equal-Height Interactive Platform Cards + Inter-Card Hairline Connections */}
          <div className="relative grid grid-cols-1 lg:grid-cols-3 gap-3.5 lg:gap-5 items-stretch">
            {/* Desktop Horizontal Hairline Bridges Across Card Gutters */}
            <svg
              className="hidden lg:block absolute inset-0 w-full h-full pointer-events-none z-0"
              viewBox="0 0 1000 280"
              preserveAspectRatio="none"
              fill="none"
              aria-hidden="true"
            >
              {/* Bridge 1: Courses -> Workshops */}
              <path
                d="M312 112 C328 96, 338 96, 354 112"
                className="dta-hairline-dash stroke-light-outline/30 dark:stroke-dark-outline/40"
                strokeWidth="1.5"
              />
              <path
                d="M312 112 C328 96, 338 96, 354 112"
                pathLength="100"
                className="dta-hairline-trace stroke-[#FF6B35]"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
              {/* Bridge 2: Workshops -> AI Interviewer */}
              <path
                d="M646 112 C662 96, 672 96, 688 112"
                className="dta-hairline-dash stroke-light-outline/30 dark:stroke-dark-outline/40"
                strokeWidth="1.5"
              />
              <path
                d="M646 112 C662 96, 672 96, 688 112"
                pathLength="100"
                style={{ animationDelay: '1.1s' }}
                className="dta-hairline-trace stroke-[#4EA8FF]"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
            </svg>

            {/* Card 1: DTA Courses */}
            <article className="relative z-10 group dta-card-hover h-full bg-light-surface-container dark:bg-dark-surface-container border-2 border-light-outline dark:border-dark-outline rounded-xl p-3.5 lg:p-4 dta-shadow-lg flex flex-col justify-between gap-2.5">
              <div className="flex-1 flex flex-col gap-2">
                <div className="w-full h-24 lg:h-[clamp(74px,11.5dvh,102px)] rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border-2 border-light-outline dark:border-dark-outline flex items-center justify-center overflow-hidden">
                  <svg
                    className="w-32 h-20 lg:h-[clamp(62px,9.5dvh,84px)] transition-transform duration-200 group-hover:scale-105"
                    viewBox="0 0 160 112"
                    fill="none"
                    aria-hidden="true"
                  >
                    <rect
                      x="13"
                      y="10"
                      width="134"
                      height="92"
                      rx="13"
                      className="dta-hairline-dash-slow stroke-light-outline/20 dark:stroke-dark-outline/30"
                      strokeWidth="1.1"
                    />
                    <rect
                      x="20"
                      y="16"
                      width="120"
                      height="80"
                      rx="10"
                      fill="#FFF8F0"
                      stroke="#1B1F3B"
                      strokeWidth="2.5"
                    />
                    <rect
                      x="20"
                      y="16"
                      width="120"
                      height="22"
                      rx="10"
                      fill="#6EE7B7"
                      stroke="#1B1F3B"
                      strokeWidth="2.5"
                    />
                    <circle className="dta-node-pulse" cx="34" cy="27" r="3" fill="#1B1F3B" />
                    <circle className="dta-node-pulse dta-loop-delay-1" cx="44" cy="27" r="3" fill="#1B1F3B" />
                    <rect className="dta-cursor-blink" x="118" y="23" width="8" height="8" rx="1.5" fill="#1B1F3B" />
                    <path
                      d="M78 56 H84 M56 62 V70"
                      stroke="#1B1F3B"
                      strokeOpacity="0.35"
                      strokeWidth="1.2"
                      strokeDasharray="2 2"
                    />
                    <rect
                      className="dta-course-bar-1"
                      x="34"
                      y="50"
                      width="44"
                      height="12"
                      rx="4"
                      fill="#FF6B35"
                      stroke="#1B1F3B"
                      strokeWidth="2"
                    />
                    <rect
                      className="dta-course-bar-2"
                      x="84"
                      y="50"
                      width="42"
                      height="12"
                      rx="4"
                      fill="#FFE066"
                      stroke="#1B1F3B"
                      strokeWidth="2"
                    />
                    <rect
                      className="dta-course-bar-3"
                      x="34"
                      y="70"
                      width="92"
                      height="12"
                      rx="4"
                      fill="#4EA8FF"
                      stroke="#1B1F3B"
                      strokeWidth="2"
                    />
                  </svg>
                </div>

                <div className="flex flex-col gap-1">
                  <h2 className="font-headline text-[19px] lg:text-[20px] leading-tight text-light-on-surface dark:text-dark-on-surface">
                    DTA Courses
                  </h2>
                  <p className="font-title text-[14px] leading-snug text-light-on-surface dark:text-dark-on-surface">
                    Learn and develop your skills.
                  </p>
                  <p className="font-body text-[13px] leading-[1.4] text-light-on-surface-muted dark:text-dark-on-surface-muted mt-0.5">
                    Structured learning space to build foundational knowledge across the areas you choose to explore.
                  </p>
                </div>
              </div>

              <footer className="pt-2 border-t-2 border-light-outline-subtle dark:border-dark-outline-subtle">
                <button
                  type="button"
                  onClick={() => openPreview('courses')}
                  className="dta-press w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border-2 border-light-outline dark:border-dark-outline dta-shadow-md"
                >
                  <span className="font-label text-label-lg">Explore</span>
                  <span
                    className="material-symbols-outlined text-[18px] transition-transform duration-150 group-hover:translate-x-1"
                    aria-hidden="true"
                  >
                    arrow_forward
                  </span>
                </button>
              </footer>
            </article>

            {/* Mobile Vertical Hairline Connector: Courses -> Workshops */}
            <div className="lg:hidden flex justify-center -my-2 pointer-events-none" aria-hidden="true">
              <svg className="w-4 h-4" viewBox="0 0 16 16" fill="none">
                <line
                  x1="8"
                  y1="0"
                  x2="8"
                  y2="16"
                  className="dta-hairline-dash stroke-light-outline/30 dark:stroke-dark-outline/40"
                  strokeWidth="1.4"
                />
                <line
                  x1="8"
                  y1="0"
                  x2="8"
                  y2="16"
                  pathLength="100"
                  className="dta-hairline-trace stroke-[#FF6B35]"
                  strokeWidth="1.6"
                />
              </svg>
            </div>

            {/* Card 2: DTA Workshops */}
            <article className="relative z-10 group dta-card-hover h-full bg-light-surface-container dark:bg-dark-surface-container border-2 border-light-outline dark:border-dark-outline rounded-xl p-3.5 lg:p-4 dta-shadow-lg flex flex-col justify-between gap-2.5">
              <div className="flex-1 flex flex-col gap-2">
                <div className="w-full h-24 lg:h-[clamp(74px,11.5dvh,102px)] rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border-2 border-light-outline dark:border-dark-outline flex items-center justify-center overflow-hidden">
                  <svg
                    className="w-32 h-20 lg:h-[clamp(62px,9.5dvh,84px)] transition-transform duration-200 group-hover:scale-105"
                    viewBox="0 0 160 112"
                    fill="none"
                    aria-hidden="true"
                  >
                    <rect
                      x="24"
                      y="20"
                      width="112"
                      height="72"
                      rx="12"
                      fill="#FFE066"
                      stroke="#1B1F3B"
                      strokeWidth="2.5"
                    />
                    <circle
                      cx="58"
                      cy="56"
                      r="24"
                      className="dta-hairline-orbit stroke-[#1B1F3B]/30"
                      strokeWidth="1.1"
                      strokeDasharray="3 4"
                    />
                    <path
                      d="M76 48 L86 45 M76 64 L86 67"
                      stroke="#1B1F3B"
                      strokeOpacity="0.4"
                      strokeWidth="1.2"
                      strokeDasharray="2 2"
                    />
                    <circle className="dta-pulse-ring" cx="58" cy="56" r="20" stroke="#FF6B35" strokeWidth="2.5" />
                    <g className="dta-node-pulse">
                      <circle cx="58" cy="56" r="18" fill="#FFF8F0" stroke="#1B1F3B" strokeWidth="2.5" />
                      <polygon
                        points="54,48 68,56 54,64"
                        fill="#FF6B35"
                        stroke="#1B1F3B"
                        strokeWidth="2"
                        strokeLinejoin="round"
                      />
                    </g>
                    <rect
                      className="dta-block-shift-1"
                      x="86"
                      y="38"
                      width="36"
                      height="14"
                      rx="4"
                      fill="#6EE7B7"
                      stroke="#1B1F3B"
                      strokeWidth="2"
                    />
                    <rect
                      className="dta-block-shift-2"
                      x="86"
                      y="60"
                      width="36"
                      height="14"
                      rx="4"
                      fill="#4EA8FF"
                      stroke="#1B1F3B"
                      strokeWidth="2"
                    />
                  </svg>
                </div>

                <div className="flex flex-col gap-1">
                  <h2 className="font-headline text-[19px] lg:text-[20px] leading-tight text-light-on-surface dark:text-dark-on-surface">
                    DTA Workshops
                  </h2>
                  <p className="font-title text-[14px] leading-snug text-light-on-surface dark:text-dark-on-surface">
                    Build real-world projects.
                  </p>
                  <p className="font-body text-[13px] leading-[1.4] text-light-on-surface-muted dark:text-dark-on-surface-muted mt-0.5">
                    Hands-on, project-focused sessions for turning ideas into practical work and seeing how roles feel
                    in practice.
                  </p>
                </div>
              </div>

              <footer className="pt-2 border-t-2 border-light-outline-subtle dark:border-dark-outline-subtle">
                <button
                  type="button"
                  onClick={() => openPreview('workshops')}
                  className="dta-press w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border-2 border-light-outline dark:border-dark-outline dta-shadow-md"
                >
                  <span className="font-label text-label-lg">Explore</span>
                  <span
                    className="material-symbols-outlined text-[18px] transition-transform duration-150 group-hover:translate-x-1"
                    aria-hidden="true"
                  >
                    arrow_forward
                  </span>
                </button>
              </footer>
            </article>

            {/* Mobile Vertical Hairline Connector: Workshops -> AI Interviewer */}
            <div className="lg:hidden flex justify-center -my-2 pointer-events-none" aria-hidden="true">
              <svg className="w-4 h-4" viewBox="0 0 16 16" fill="none">
                <line
                  x1="8"
                  y1="0"
                  x2="8"
                  y2="16"
                  className="dta-hairline-dash stroke-light-outline/30 dark:stroke-dark-outline/40"
                  strokeWidth="1.4"
                />
                <line
                  x1="8"
                  y1="0"
                  x2="8"
                  y2="16"
                  pathLength="100"
                  style={{ animationDelay: '1.1s' }}
                  className="dta-hairline-trace stroke-[#4EA8FF]"
                  strokeWidth="1.6"
                />
              </svg>
            </div>

            {/* Card 3: DTA AI Interviewer */}
            <article className="relative z-10 group dta-card-hover h-full bg-light-surface-container dark:bg-dark-surface-container border-2 border-light-outline dark:border-dark-outline rounded-xl p-3.5 lg:p-4 dta-shadow-lg flex flex-col justify-between gap-2.5">
              <div className="flex-1 flex flex-col gap-2">
                <div className="w-full h-24 lg:h-[clamp(74px,11.5dvh,102px)] rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border-2 border-light-outline dark:border-dark-outline flex items-center justify-center overflow-hidden">
                  <svg
                    className="w-32 h-20 lg:h-[clamp(62px,9.5dvh,84px)] transition-transform duration-200 group-hover:scale-105"
                    viewBox="0 0 160 112"
                    fill="none"
                    aria-hidden="true"
                  >
                    <path
                      d="M98 36 C120 36, 128 42, 128 54"
                      className="dta-hairline-dash stroke-light-outline/30 dark:stroke-dark-outline/40"
                      strokeWidth="1.2"
                    />
                    <path
                      d="M98 36 C120 36, 128 42, 128 54"
                      pathLength="100"
                      className="dta-hairline-trace stroke-[#1272D9] dark:stroke-[#4EA8FF]"
                      strokeWidth="1.4"
                      strokeLinecap="round"
                    />
                    <rect
                      x="22"
                      y="20"
                      width="76"
                      height="52"
                      rx="12"
                      fill="#4EA8FF"
                      stroke="#1B1F3B"
                      strokeWidth="2.5"
                    />
                    <circle
                      className="dta-node-pulse"
                      cx="32"
                      cy="30"
                      r="3"
                      fill="#6EE7B7"
                      stroke="#1B1F3B"
                      strokeWidth="1.5"
                    />
                    <rect
                      className="dta-wave-bar-1"
                      x="38"
                      y="38"
                      width="8"
                      height="16"
                      rx="4"
                      fill="#FFF8F0"
                      stroke="#1B1F3B"
                      strokeWidth="2"
                    />
                    <rect
                      className="dta-wave-bar-2"
                      x="52"
                      y="32"
                      width="8"
                      height="28"
                      rx="4"
                      fill="#FFE066"
                      stroke="#1B1F3B"
                      strokeWidth="2"
                    />
                    <rect
                      className="dta-wave-bar-3"
                      x="66"
                      y="36"
                      width="8"
                      height="20"
                      rx="4"
                      fill="#FFF8F0"
                      stroke="#1B1F3B"
                      strokeWidth="2"
                    />
                    <g className="dta-float">
                      <rect
                        x="84"
                        y="54"
                        width="54"
                        height="38"
                        rx="10"
                        fill="#FF6B35"
                        stroke="#1B1F3B"
                        strokeWidth="2.5"
                      />
                      <path
                        d="M98 73 L106 81 L122 65"
                        stroke="#FFF8F0"
                        strokeWidth="3"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </g>
                  </svg>
                </div>

                <div className="flex flex-col gap-1">
                  <h2 className="font-headline text-[19px] lg:text-[20px] leading-tight text-light-on-surface dark:text-dark-on-surface">
                    DTA AI Interviewer
                  </h2>
                  <p className="font-title text-[14px] leading-snug text-light-on-surface dark:text-dark-on-surface">
                    Practise and prepare for interviews.
                  </p>
                  <p className="font-body text-[13px] leading-[1.4] text-light-on-surface-muted dark:text-dark-on-surface-muted mt-0.5">
                    Guided interview practice space for rehearsing explanations and building confidence over time.
                  </p>
                </div>
              </div>

              <footer className="pt-2 border-t-2 border-light-outline-subtle dark:border-dark-outline-subtle">
                <button
                  type="button"
                  onClick={() => openPreview('interviewer')}
                  className="dta-press w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border-2 border-light-outline dark:border-dark-outline dta-shadow-md"
                >
                  <span className="font-label text-label-lg">Explore</span>
                  <span
                    className="material-symbols-outlined text-[18px] transition-transform duration-150 group-hover:translate-x-1"
                    aria-hidden="true"
                  >
                    arrow_forward
                  </span>
                </button>
              </footer>
            </article>
          </div>
        </section>

        {/* Bottom Action: Confirmation & Navigation */}
        <section className="shrink-0 flex flex-col sm:flex-row items-center justify-between gap-2.5 pt-2 border-t-2 border-light-outline-subtle dark:border-dark-outline-subtle">
          <p className="font-body text-body-sm lg:text-[13.5px] text-light-on-surface-muted dark:text-dark-on-surface-muted text-center sm:text-left">
            {isNeutralExploration || !feedback
              ? 'Your report is saved. You can revisit it in Survey History at any time.'
              : 'Your report and your preferences are saved. You can revisit them in Survey History at any time.'}
          </p>
          <div className="flex max-[374px]:flex-wrap justify-center items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => router.push(`/results/${attemptId}`)}
              className="dta-press inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full bg-transparent text-light-on-surface dark:text-dark-on-surface border-2 border-light-outline dark:border-dark-outline hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high whitespace-nowrap"
            >
              <span className="font-label text-label-sm">View Report</span>
            </button>
            <button
              type="button"
              onClick={() => router.push('/dashboard')}
              className="group dta-press inline-flex items-center justify-center gap-2 px-5 py-2 rounded-full bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface border-2 border-light-outline dark:border-dark-outline dta-shadow-md whitespace-nowrap"
            >
              <span
                className="material-symbols-outlined text-[18px] transition-transform duration-150 group-hover:-translate-x-0.5"
                aria-hidden="true"
              >
                arrow_back
              </span>
              <span className="font-label text-label-lg">Back to Dashboard</span>
            </button>
          </div>
        </section>
      </main>

      {/* Interactive Ecosystem Overview Modal (No Unconfigured Programme Claims) */}
      {previewPlatform && (
        <div
          className="dta-fade-in fixed inset-0 bg-brand-navy/60 z-50 flex items-center justify-center p-gutter-md"
          onClick={() => setPreviewPlatform(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="ecosystem-preview-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-light-surface-container dark:bg-dark-surface-container border-2 border-light-outline dark:border-dark-outline rounded-xl p-gutter-lg md:p-gutter-xl dta-shadow-lg flex flex-col gap-gutter-md dta-confirm"
          >
            <div className="flex items-center justify-between gap-gutter-sm">
              <span
                className={`px-3 py-0.5 rounded-full border border-light-outline font-mono text-mono-sm ${previewPlatform.accentBg}`}
              >
                {previewPlatform.tag}
              </span>
              <button
                type="button"
                onClick={() => setPreviewPlatform(null)}
                aria-label="Close ecosystem overview"
                className="dta-press inline-flex items-center justify-center w-9 h-9 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container-high border-2 border-light-outline dark:border-dark-outline dta-shadow-sm"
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
                  className="flex items-start gap-gutter-sm p-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline dark:border-dark-outline"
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

            <p className="font-body text-[12.5px] leading-snug text-light-on-surface-muted dark:text-dark-on-surface-muted bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-subtle dark:border-dark-outline-subtle rounded-md px-3 py-2">
              {previewPlatform.note}
            </p>

            <div className="flex items-center justify-end gap-gutter-sm pt-gutter-xs">
              <button
                type="button"
                onClick={() => setPreviewPlatform(null)}
                className="dta-press px-gutter-lg py-2.5 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border-2 border-light-outline dark:border-dark-outline dta-shadow-sm font-label text-label-lg"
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
