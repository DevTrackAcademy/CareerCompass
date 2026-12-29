'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { BrandMark } from '@/src/components/BrandMark';
import { ThemeToggle } from '@/src/components/ThemeToggle';
import { readResult } from '@/src/lib/assessment-client';

const SYNTHESIS_STEPS = [
  {
    id: 'interests',
    label: 'Interests',
    message: 'Understanding your interests.',
    icon: 'lightbulb',
    badgeClass: 'bg-light-milestone dark:bg-dark-milestone text-light-on-milestone dark:text-dark-on-milestone',
  },
  {
    id: 'working_style',
    label: 'Working Style',
    message: 'Exploring your working style.',
    icon: 'tune',
    badgeClass: 'bg-light-tertiary dark:bg-dark-tertiary text-light-on-tertiary dark:text-dark-on-tertiary',
  },
  {
    id: 'evidence',
    label: 'Career Evidence',
    message: 'Connecting career evidence.',
    icon: 'hub',
    badgeClass:
      'bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container',
  },
  {
    id: 'report',
    label: 'Report',
    message: 'Preparing your exploration report.',
    icon: 'description',
    badgeClass: 'bg-light-secondary dark:bg-dark-secondary text-light-on-secondary dark:text-dark-on-secondary',
  },
];

// Representative visual examples only — not a fixed or exhaustive list of career directions.
const REPRESENTATIVE_PATHS = [
  { label: 'Frontend & UI', color: '#FFE066' },
  { label: 'Backend & APIs', color: '#FF6B35' },
  { label: 'AI & Applied ML', color: '#4EA8FF' },
  { label: 'System Design & Cloud', color: '#6EE7B7' },
];

const STEP_MS = 650;
const PROGRESS = [16, 48, 72, 92];
const pause = (ms) => new Promise((resolve) => window.setTimeout(resolve, ms));

export const ResultsLoadingPage = ({ attemptId }) => {
  const router = useRouter();

  const [readinessState, setReadinessState] = useState('processing');
  const [stepIdx, setStepIdx] = useState(0);
  const [errorMessage, setErrorMessage] = useState('');
  const [retryCount, setRetryCount] = useState(0);
  const progressPct = readinessState === 'ready' ? 100 : PROGRESS[stepIdx];

  // The report opens only after the server has returned the saved result. The steps are an animation beside that.
  useEffect(() => {
    let cancelled = false;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const open = async () => {
      const result = readResult(attemptId);
      for (let step = 1; step < SYNTHESIS_STEPS.length && !reduced; step++) {
        await pause(STEP_MS);
        if (cancelled) return;
        setReadinessState('processing');
        setStepIdx(step);
      }
      const { error } = await result;
      if (cancelled) return;
      if (error) {
        setErrorMessage(error.message);
        setReadinessState('error');
        return;
      }
      setReadinessState('ready');
      await pause(reduced ? 350 : 600);
      if (!cancelled) router.replace(`/results/${attemptId}`);
    };
    open();

    return () => {
      cancelled = true;
    };
  }, [attemptId, retryCount, router]);

  const handleRetry = () => {
    setErrorMessage('');
    setReadinessState('retrying');
    setStepIdx(0);
    setRetryCount((count) => count + 1);
  };

  const isReady = readinessState === 'ready';
  const isError = readinessState === 'error';
  const isRetrying = readinessState === 'retrying';

  const headerPillLabel = isError
    ? 'Report Unavailable'
    : isReady
      ? 'Report Ready'
      : isRetrying
        ? 'Retrying Check'
        : 'Preparing Report';

  const headerPillClasses = isError
    ? 'bg-light-error dark:bg-dark-error text-light-on-error dark:text-dark-on-error'
    : isReady
      ? 'bg-light-secondary dark:bg-dark-secondary text-light-on-secondary dark:text-dark-on-secondary'
      : 'bg-light-milestone dark:bg-dark-milestone text-light-on-milestone dark:text-dark-on-milestone';

  const mainHeading = isError
    ? 'Your report is not ready just yet'
    : isReady
      ? 'Your exploration report is ready'
      : 'Preparing your exploration report...';

  const activeMessage = isError
    ? errorMessage
    : isReady
      ? 'Opening your exploration report across 16 technology career directions.'
      : isRetrying
        ? 'Reconnecting to check if your exploration report is available.'
        : SYNTHESIS_STEPS[stepIdx]?.message || SYNTHESIS_STEPS[0].message;

  const statusMetaLabel = isError
    ? 'REPORT CHECK PAUSED'
    : isReady
      ? 'REPORT READY'
      : isRetrying
        ? 'RETRYING REPORT CHECK'
        : 'PREPARING EXPLORATION REPORT';

  const footerHint = isError
    ? 'Retry when you are ready, or return to your dashboard.'
    : isReady
      ? 'Opening your report now...'
      : 'Results will open automatically once your report is available.';

  return (
    <div className="dta-page-transition min-h-(--dta-screen) flex flex-col">
      {/* Compact Top Header */}
      <header className="w-full shrink-0 border-b-2 border-light-outline dark:border-dark-outline bg-light-surface dark:bg-dark-surface">
        <div className="max-w-5xl mx-auto px-gutter-md md:px-page-margin py-2 flex items-center justify-between gap-gutter-md">
          <BrandMark to="/dashboard" hideSubtitleOnMobile size="sm" />
          <div className="flex items-center gap-gutter-sm">
            <span
              className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border-2 border-light-outline dark:border-dark-outline dta-shadow-sm transition-colors duration-150 ${headerPillClasses}`}
            >
              <span
                className={`material-symbols-outlined text-[15px] ${
                  isReady ? '' : isError ? '' : isRetrying ? 'dta-spin-smooth' : 'dta-float'
                }`}
                aria-hidden="true"
              >
                {isError ? 'error' : isReady ? 'check_circle' : isRetrying ? 'refresh' : 'route'}
              </span>
              <span className="font-label text-label-sm">{headerPillLabel}</span>
            </span>
            <ThemeToggle />
          </div>
        </div>
      </header>

      {/* Single-Viewport Synthesis Stage */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-gutter-md md:px-page-margin py-2.5 md:py-[clamp(6px,1.2dvh,16px)] flex flex-col justify-center gap-2 md:gap-[clamp(6px,1.2dvh,14px)]">
        {/* Compact Title & Dynamic Status Message */}
        <section className="flex flex-col items-center text-center gap-1 shrink-0">
          <span className="px-2.5 py-0.5 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container border-2 border-light-outline dark:border-dark-outline font-mono text-[10.5px] leading-tight text-light-on-surface-muted dark:text-dark-on-surface-muted">
            CAREER EXPLORATION SYNTHESIS
          </span>
          <h1 className="font-display text-[20px] leading-[1.15] sm:text-[24px] lg:text-[clamp(1.35rem,1.9vw,1.75rem)] text-light-on-surface dark:text-dark-on-surface text-balance">
            {mainHeading}
          </h1>
          <p
            className="font-body text-[13px] md:text-[14px] leading-snug text-light-on-surface-muted dark:text-dark-on-surface-muted max-w-2xl min-h-[2.6em] sm:min-h-[1.4em] text-pretty"
            aria-live="polite"
          >
            {activeMessage}
          </p>
        </section>

        {/* Animated 2D Pathway Synthesis Constellation Card */}
        <section
          className="bg-light-surface-container dark:bg-dark-surface-container border-2 border-light-outline dark:border-dark-outline rounded-xl p-3 md:p-[clamp(10px,1.6dvh,18px)] dta-shadow-lg flex flex-col gap-2 md:gap-[clamp(6px,1.2dvh,12px)]"
          aria-label="Interests, working style, and career evidence connecting into representative career pathways"
        >
          {/* Responsive 2D Synthesis Constellation (SVG + CSS only) */}
          <div className="w-full flex flex-col items-center gap-1">
            <svg
              className="w-full h-[clamp(128px,24dvh,215px)]"
              viewBox="0 0 850 280"
              preserveAspectRatio="xMidYMid meet"
              fill="none"
              role="img"
              aria-label="Animated pathway diagram connecting Interests, Working Style, and Career Evidence through a central hub into representative career pathway examples"
            >
              {/* Flowing Curves from 3 Left Nodes (x=164) to Hub (x=360, y=140) */}
              <path
                id="load-in-1"
                className={`dta-path-line ${!isError && stepIdx >= 0 ? 'dta-path-active' : 'dta-path-dim'}`}
                d="M164 52 C260 52, 290 140, 360 140"
                stroke="#FFE066"
                strokeWidth="3.5"
                strokeLinecap="round"
              />
              <path
                id="load-in-2"
                className={`dta-path-line ${!isError && stepIdx >= 1 ? 'dta-path-active' : 'dta-path-dim'}`}
                d="M164 140 C240 140, 290 140, 360 140"
                stroke="#4EA8FF"
                strokeWidth="3.5"
                strokeLinecap="round"
              />
              <path
                id="load-in-3"
                className={`dta-path-line ${!isError && stepIdx >= 2 ? 'dta-path-active' : 'dta-path-dim'}`}
                d="M164 228 C260 228, 290 140, 360 140"
                stroke="#6EE7B7"
                strokeWidth="3.5"
                strokeLinecap="round"
              />

              {/* Subtle 1.5px hairline travelling highlights along converging pathways */}
              <path
                d="M164 52 C260 52, 290 140, 360 140"
                pathLength="100"
                style={{
                  opacity: !isError && stepIdx >= 0 ? 0.9 : 0.25,
                  transition: 'opacity 220ms ease-out',
                }}
                className="dta-hairline-trace stroke-[#C78F00] dark:stroke-[#FFE066]"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
              <path
                d="M164 140 C240 140, 290 140, 360 140"
                pathLength="100"
                style={{
                  opacity: !isError && stepIdx >= 1 ? 0.9 : 0.25,
                  animationDelay: '0.7s',
                  transition: 'opacity 220ms ease-out',
                }}
                className="dta-hairline-trace stroke-[#1272D9] dark:stroke-[#4EA8FF]"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
              <path
                d="M164 228 C260 228, 290 140, 360 140"
                pathLength="100"
                style={{
                  opacity: !isError && stepIdx >= 2 ? 0.9 : 0.25,
                  animationDelay: '1.4s',
                  transition: 'opacity 220ms ease-out',
                }}
                className="dta-hairline-trace stroke-[#0F9666] dark:stroke-[#6EE7B7]"
                strokeWidth="1.5"
                strokeLinecap="round"
              />

              {/* Flowing Curves from Hub (x=448, y=140) to 4 Representative Career Pathways (x=592) */}
              <path
                id="load-out-1"
                className={`dta-path-line ${!isError && stepIdx >= 1 ? 'dta-path-active' : 'dta-path-dim'}`}
                d="M448 140 C518 140, 526 40, 592 40"
                stroke="#FFE066"
                strokeWidth="3"
                strokeLinecap="round"
              />
              <path
                id="load-out-2"
                className={`dta-path-line ${!isError && stepIdx >= 1 ? 'dta-path-active' : 'dta-path-dim'}`}
                d="M448 140 C518 140, 526 106, 592 106"
                stroke="#FF6B35"
                strokeWidth="3"
                strokeLinecap="round"
              />
              <path
                id="load-out-3"
                className={`dta-path-line ${!isError && stepIdx >= 2 ? 'dta-path-active' : 'dta-path-dim'}`}
                d="M448 140 C518 140, 526 174, 592 174"
                stroke="#4EA8FF"
                strokeWidth="3"
                strokeLinecap="round"
              />
              <path
                id="load-out-4"
                className={`dta-path-line ${!isError && stepIdx >= 2 ? 'dta-path-active' : 'dta-path-dim'}`}
                d="M448 140 C518 140, 526 240, 592 240"
                stroke="#6EE7B7"
                strokeWidth="3"
                strokeLinecap="round"
              />

              {/* Subtle 1.5px hairline travelling highlights along diverging pathways */}
              <path
                d="M448 140 C518 140, 526 40, 592 40"
                pathLength="100"
                style={{
                  opacity: !isError && stepIdx >= 1 ? 0.9 : 0.25,
                  animationDelay: '0.4s',
                  transition: 'opacity 220ms ease-out',
                }}
                className="dta-hairline-trace stroke-[#C78F00] dark:stroke-[#FFE066]"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
              <path
                d="M448 140 C518 140, 526 106, 592 106"
                pathLength="100"
                style={{
                  opacity: !isError && stepIdx >= 1 ? 0.9 : 0.25,
                  animationDelay: '1.1s',
                  transition: 'opacity 220ms ease-out',
                }}
                className="dta-hairline-trace stroke-[#DF460E] dark:stroke-[#FF6B35]"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
              <path
                d="M448 140 C518 140, 526 174, 592 174"
                pathLength="100"
                style={{
                  opacity: !isError && stepIdx >= 2 ? 0.9 : 0.25,
                  animationDelay: '1.8s',
                  transition: 'opacity 220ms ease-out',
                }}
                className="dta-hairline-trace stroke-[#1272D9] dark:stroke-[#4EA8FF]"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
              <path
                d="M448 140 C518 140, 526 240, 592 240"
                pathLength="100"
                style={{
                  opacity: !isError && stepIdx >= 2 ? 0.9 : 0.25,
                  animationDelay: '2.5s',
                  transition: 'opacity 220ms ease-out',
                }}
                className="dta-hairline-trace stroke-[#0F9666] dark:stroke-[#6EE7B7]"
                strokeWidth="1.5"
                strokeLinecap="round"
              />

              {/* Continuously Moving & Rotating Geometric Shapes Converging Into the Hub */}
              <g className="dta-motion-el">
                <circle cx="0" cy="0" r="6" fill="#FFE066" stroke="#1B1F3B" strokeWidth="2" />
                <animateMotion dur="2.2s" repeatCount="indefinite" rotate="auto">
                  <mpath href="#load-in-1" />
                </animateMotion>
              </g>
              <g className="dta-motion-el">
                <rect x="-6" y="-6" width="12" height="12" rx="3" fill="#4EA8FF" stroke="#1B1F3B" strokeWidth="2">
                  <animateTransform
                    attributeName="transform"
                    type="rotate"
                    from="0"
                    to="360"
                    dur="2.8s"
                    repeatCount="indefinite"
                  />
                </rect>
                <animateMotion dur="2.0s" begin="0.45s" repeatCount="indefinite">
                  <mpath href="#load-in-2" />
                </animateMotion>
              </g>
              <g className="dta-motion-el">
                <polygon points="0,-7 7,6 -7,6" fill="#6EE7B7" stroke="#1B1F3B" strokeWidth="2" strokeLinejoin="round">
                  <animateTransform
                    attributeName="transform"
                    type="rotate"
                    from="360"
                    to="0"
                    dur="3.2s"
                    repeatCount="indefinite"
                  />
                </polygon>
                <animateMotion dur="2.3s" begin="0.9s" repeatCount="indefinite">
                  <mpath href="#load-in-3" />
                </animateMotion>
              </g>

              {/* Continuously Flowing Pathway Shapes From Hub to Representative Tracks */}
              <g className="dta-motion-el">
                <circle cx="0" cy="0" r="4.5" fill="#FFE066" stroke="#1B1F3B" strokeWidth="1.8" />
                <animateMotion dur="2.4s" begin="0.2s" repeatCount="indefinite">
                  <mpath href="#load-out-1" />
                </animateMotion>
              </g>
              <g className="dta-motion-el">
                <circle cx="0" cy="0" r="4.5" fill="#FF6B35" stroke="#1B1F3B" strokeWidth="1.8" />
                <animateMotion dur="2.1s" begin="0.6s" repeatCount="indefinite">
                  <mpath href="#load-out-2" />
                </animateMotion>
              </g>
              <g className="dta-motion-el">
                <rect x="-4.5" y="-4.5" width="9" height="9" rx="2" fill="#4EA8FF" stroke="#1B1F3B" strokeWidth="1.8" />
                <animateMotion dur="2.3s" begin="1.0s" repeatCount="indefinite">
                  <mpath href="#load-out-3" />
                </animateMotion>
              </g>
              <g className="dta-motion-el">
                <circle cx="0" cy="0" r="4.5" fill="#6EE7B7" stroke="#1B1F3B" strokeWidth="1.8" />
                <animateMotion dur="2.5s" begin="0.8s" repeatCount="indefinite">
                  <mpath href="#load-out-4" />
                </animateMotion>
              </g>

              {/* Left Node 1: Interests */}
              <g className={!isError && stepIdx === 0 ? 'dta-node-pulse' : 'dta-float'}>
                <rect x="18" y="24" width="146" height="56" rx="14" fill="#FFE066" stroke="#1B1F3B" strokeWidth="3" />
                <text
                  x="91"
                  y="57"
                  textAnchor="middle"
                  fill="#1B1F3B"
                  fontFamily="Space Grotesk, sans-serif"
                  fontWeight="700"
                  fontSize="16"
                >
                  Interests
                </text>
              </g>

              {/* Left Node 2: Working Style */}
              <g className={!isError && stepIdx === 1 ? 'dta-node-pulse' : 'dta-float-alt dta-loop-delay-1'}>
                <rect x="18" y="112" width="146" height="56" rx="14" fill="#4EA8FF" stroke="#1B1F3B" strokeWidth="3" />
                <text
                  x="91"
                  y="145"
                  textAnchor="middle"
                  fill="#1B1F3B"
                  fontFamily="Space Grotesk, sans-serif"
                  fontWeight="700"
                  fontSize="15.5"
                >
                  Working Style
                </text>
              </g>

              {/* Left Node 3: Evidence */}
              <g className={!isError && stepIdx === 2 ? 'dta-node-pulse' : 'dta-float dta-loop-delay-2'}>
                <rect x="18" y="200" width="146" height="56" rx="14" fill="#6EE7B7" stroke="#1B1F3B" strokeWidth="3" />
                <text
                  x="91"
                  y="233"
                  textAnchor="middle"
                  fill="#1B1F3B"
                  fontFamily="Space Grotesk, sans-serif"
                  fontWeight="700"
                  fontSize="16"
                >
                  Evidence
                </text>
              </g>

              {/* Center Synthesis Compass Hub */}
              <circle
                className="dta-pulse-ring"
                cx="404"
                cy="140"
                r="48"
                stroke={isError ? '#FF5C7A' : '#FF6B35'}
                strokeWidth="3"
                fill="none"
                style={{
                  opacity: isError ? 0.4 : 1,
                  transition: 'opacity 220ms ease-out',
                }}
              />
              <g className="dta-node-pulse">
                <circle
                  cx="404"
                  cy="140"
                  r="46"
                  fill={isError ? '#FF5C7A' : '#FF6B35'}
                  stroke="#1B1F3B"
                  strokeWidth="3.5"
                />
                <circle cx="404" cy="140" r="32" fill="#FFF8F0" stroke="#1B1F3B" strokeWidth="2.5" />
                <g className={isError ? undefined : 'dta-compass-spin-slow'}>
                  <polygon
                    points="404,115 412,140 404,165 396,140"
                    fill={isError ? '#FF5C7A' : '#FF6B35'}
                    stroke="#1B1F3B"
                    strokeWidth="2"
                    strokeLinejoin="round"
                  />
                </g>
                <circle cx="404" cy="140" r="5" fill="#1B1F3B" />
              </g>

              {/* Right Representative Pathway Nodes — all neutral, no default highlighted recommendation */}
              {REPRESENTATIVE_PATHS.map((path, i) => {
                const y = 16 + i * 66;
                const floatClass = i % 2 === 0 ? 'dta-float' : 'dta-float-alt';
                return (
                  <g key={path.label} className={floatClass} style={{ animationDelay: `${i * 0.35}s` }}>
                    <rect
                      x="592"
                      y={y}
                      width="240"
                      height="48"
                      rx="12"
                      fill="#FFF8F0"
                      stroke="#1B1F3B"
                      strokeWidth="2.5"
                    />
                    <circle cx="614" cy={y + 24} r="7.5" fill={path.color} stroke="#1B1F3B" strokeWidth="2" />
                    <text
                      x="631"
                      y={y + 29}
                      fill="#1B1F3B"
                      fontFamily="Space Grotesk, sans-serif"
                      fontWeight="700"
                      fontSize="13.5"
                    >
                      {path.label}
                    </text>
                  </g>
                );
              })}
            </svg>

            <p className="font-mono text-[10.5px] text-light-on-surface-muted dark:text-dark-on-surface-muted text-center">
              Representative examples from 16 technology career directions
            </p>
          </div>

          {/* 4 Compact Synthesis Stage Pills */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            {SYNTHESIS_STEPS.map((s, idx) => {
              const done = isReady || (!isError && idx < stepIdx);
              const active = !isReady && !isError && idx === stepIdx;
              const failed = isError && idx === stepIdx;
              return (
                <div
                  key={s.id}
                  className={`flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg border-2 transition-colors duration-150 ${
                    failed
                      ? 'bg-light-surface-container-low dark:bg-dark-surface-container-high border-light-error dark:border-dark-error dta-shadow-sm'
                      : done || active
                        ? 'bg-light-surface-container-low dark:bg-dark-surface-container-high border-light-outline dark:border-dark-outline dta-shadow-sm'
                        : 'bg-light-surface-container dark:bg-dark-surface-container border-light-outline-subtle dark:border-dark-outline-subtle opacity-75'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`inline-flex items-center justify-center w-6 h-6 rounded-sm border border-light-outline shrink-0 ${s.badgeClass}`}
                    >
                      <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                        {s.icon}
                      </span>
                    </span>
                    <span className="font-title text-[12.5px] font-bold leading-tight text-light-on-surface dark:text-dark-on-surface truncate">
                      {s.label}
                    </span>
                  </div>
                  <span
                    className={`material-symbols-outlined text-[17px] shrink-0 transition-transform duration-150 ${
                      failed
                        ? 'text-light-error dark:text-dark-error'
                        : done
                          ? 'text-light-on-surface dark:text-dark-secondary scale-105'
                          : active
                            ? 'text-light-on-surface dark:text-dark-tertiary dta-spin-smooth'
                            : 'text-light-on-surface-muted dark:text-dark-on-surface-muted'
                    }`}
                    aria-hidden="true"
                  >
                    {failed ? 'error' : done ? 'check_circle' : active ? 'sync' : 'radio_button_unchecked'}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Progress Bar & State-Driven Actions */}
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[11px] text-light-on-surface-muted dark:text-dark-on-surface-muted">
                {statusMetaLabel}
              </span>
              <span className="font-mono text-[11px] text-light-on-surface dark:text-dark-on-surface tabular-nums">
                {progressPct}%
              </span>
            </div>
            <div
              className="w-full h-2.5 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low border-2 border-light-outline dark:border-dark-outline overflow-hidden"
              role="progressbar"
              aria-label="Exploration report progress"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={progressPct}
            >
              <div
                style={{ width: `${progressPct}%` }}
                className={`h-full border-r-2 border-light-outline dark:border-dark-outline transition-[width] duration-progress-fill ease-progress-fill ${
                  isError
                    ? 'bg-light-error dark:bg-dark-error'
                    : isReady
                      ? 'dta-progress-fill bg-light-secondary dark:bg-dark-secondary'
                      : 'dta-progress-fill bg-light-primary dark:bg-dark-primary'
                }`}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
              <span className="font-mono text-[11px] text-light-on-surface-muted dark:text-dark-on-surface-muted">
                {footerHint}
              </span>

              <div className="flex items-center gap-2">
                {isError ? (
                  <>
                    <button
                      type="button"
                      onClick={() => router.push('/dashboard')}
                      className="dta-press inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface border-2 border-light-outline dark:border-dark-outline dta-shadow-sm font-label text-label-sm"
                    >
                      <span>Back to Dashboard</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleRetry}
                      className="dta-press inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border-2 border-light-outline dark:border-dark-outline dta-shadow-sm font-label text-label-sm"
                    >
                      <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                        refresh
                      </span>
                      <span>Retry</span>
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    disabled={!isReady}
                    onClick={() => router.replace(`/results/${attemptId}`)}
                    className={`group dta-press inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border-2 font-label text-label-sm transition-colors duration-150 ${
                      isReady
                        ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border-light-outline dark:border-dark-outline dta-shadow-sm'
                        : 'bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface-muted dark:text-dark-on-surface-muted border-light-outline-subtle dark:border-dark-outline-subtle shadow-none cursor-not-allowed'
                    }`}
                  >
                    <span>{isReady ? 'Open Report' : 'Preparing...'}</span>
                    <span
                      className="material-symbols-outlined text-[15px] transition-transform duration-150 group-hover:not-disabled:translate-x-0.5"
                      aria-hidden="true"
                    >
                      arrow_forward
                    </span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
};
