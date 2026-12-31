'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { BrandMark } from '@/src/components/BrandMark';
import { Progress, Stroke, Working } from '@/src/components/Hairline';
import { ThemeToggle } from '@/src/components/ThemeToggle';
import { readResult } from '@/src/lib/assessment-client';

const SYNTHESIS_STEPS = [
  {
    id: 'interests',
    label: 'Interests',
    message: 'Understanding your interests.',
    icon: 'lightbulb',
  },
  {
    id: 'working_style',
    label: 'Working Style',
    message: 'Exploring your working style.',
    icon: 'tune',
  },
  {
    id: 'evidence',
    label: 'Career Evidence',
    message: 'Connecting career evidence.',
    icon: 'hub',
  },
  {
    id: 'report',
    label: 'Report',
    message: 'Preparing your exploration report.',
    icon: 'description',
  },
];

/** The diagram: what goes in on the left, examples of directions on the right. `step` is the synthesis step that draws the line. */
const INPUTS = [
  { label: 'Interests', y: 40, step: 0 },
  { label: 'Working Style', y: 120, step: 1 },
  { label: 'Evidence', y: 200, step: 2 },
].map((input) => ({ ...input, d: `M151 ${input.y}H240V120H330` }));
// Representative visual examples only — not a fixed or exhaustive list of career directions.
const OUTPUTS = [
  { label: 'Frontend & UI', y: 24, step: 1 },
  { label: 'Backend & APIs', y: 88, step: 1 },
  { label: 'AI & Applied ML', y: 152, step: 2 },
  { label: 'System Design & Cloud', y: 216, step: 2 },
].map((output) => ({ ...output, d: `M410 120H485V${output.y}H560` }));
const svgText = { fill: 'currentColor', fontFamily: 'Space Grotesk, sans-serif', fontWeight: '700', fontSize: '14' };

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
      <header className="w-full shrink-0 border-b border-light-outline dark:border-dark-outline bg-light-surface dark:bg-dark-surface">
        <div className="max-w-5xl mx-auto px-gutter-md md:px-page-margin py-2 flex items-center justify-between gap-gutter-md">
          <BrandMark to="/dashboard" hideSubtitleOnMobile size="sm" />
          <div className="flex items-center gap-gutter-sm">
            <span
              className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-0.5 border border-light-outline dark:border-dark-outline ${headerPillClasses}`}
            >
              {isRetrying ? (
                <Working />
              ) : (
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                  {isError ? 'error' : isReady ? 'check_circle' : 'route'}
                </span>
              )}
              <span className="font-label text-label-sm">{headerPillLabel}</span>
            </span>
            <ThemeToggle />
          </div>
        </div>
      </header>

      {/* Single-Viewport Synthesis Stage */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-gutter-md md:px-page-margin py-2.5 md:py-[clamp(6px,1.2dvh,16px)] flex flex-col justify-center gap-2 md:gap-[clamp(6px,1.2dvh,14px)]">
        {/* Compact Title & Dynamic Status Message */}
        <section className="flex flex-col items-center text-center gap-gutter-sm pb-gutter-sm shrink-0">
          <span className="px-2.5 py-0.5 bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline font-mono text-[10.5px] leading-tight text-light-on-surface-muted dark:text-dark-on-surface-muted">
            CAREER EXPLORATION SYNTHESIS
          </span>
          <h1 className="dta-headline text-[32px] sm:text-[42px] lg:text-[48px] text-light-on-surface dark:text-dark-on-surface text-balance">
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
          className="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-3 md:p-[clamp(10px,1.6dvh,18px)] flex flex-col gap-2 md:gap-[clamp(6px,1.2dvh,12px)]"
          aria-label="Interests, working style, and career evidence connecting into representative career pathways"
        >
          <div className="w-full flex flex-col items-center gap-2 max-sm:hidden">
            <svg
              className="w-full max-w-3xl h-auto"
              viewBox="0 0 760 240"
              fill="none"
              role="img"
              aria-label="Diagram connecting Interests, Working Style, and Career Evidence through a central point to representative career pathway examples"
            >
              {/* Every line is there from the start, faintly. A step draws its own lines over them. */}
              <g className="opacity-25">
                {[...INPUTS, ...OUTPUTS].map(({ d }) => (
                  <path key={d} d={d} stroke="currentColor" shapeRendering="crispEdges" />
                ))}
              </g>
              {!isError && [...INPUTS, ...OUTPUTS].filter(({ step }) => stepIdx >= step).map(({ d }) => <Stroke key={d} d={d} trace={!isReady} />)}

              {INPUTS.map(({ label, y }) => (
                <g key={label}>
                  <rect x="0.5" y={y - 19.5} width="150" height="39" stroke="currentColor" />
                  <text x="14" y={y + 5} {...svgText}>
                    {label}
                  </text>
                </g>
              ))}

              <circle cx="370" cy="120" r="39.5" stroke="currentColor" />
              <path d="M382 108L374 124L358 132L366 116Z" stroke="currentColor" />

              {OUTPUTS.map(({ label, y }) => (
                <g key={label}>
                  <rect x="560.5" y={y - 19.5} width="199" height="39" stroke="currentColor" />
                  <text x="574" y={y + 5} {...svgText}>
                    {label}
                  </text>
                </g>
              ))}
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
                  className={`flex items-center justify-between gap-2 px-3 py-1.5 border ${
                    failed
                      ? 'bg-light-surface-container-low dark:bg-dark-surface-container-high border-light-error dark:border-dark-error'
                      : done || active
                        ? 'bg-light-surface-container-low dark:bg-dark-surface-container-high border-light-outline dark:border-dark-outline'
                        : 'bg-light-surface-container dark:bg-dark-surface-container border-light-outline-subtle dark:border-dark-outline-subtle opacity-75'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                      {s.icon}
                    </span>
                    <span className="font-title text-[12.5px] font-bold leading-tight text-light-on-surface dark:text-dark-on-surface truncate">
                      {s.label}
                    </span>
                  </div>
                  {active ? (
                    <Working />
                  ) : (
                    <span
                      className={`material-symbols-outlined text-[17px] shrink-0 ${
                        done ? 'text-light-on-surface dark:text-dark-on-surface' : 'text-light-on-surface-muted dark:text-dark-on-surface-muted'
                      }`}
                      aria-hidden="true"
                    >
                      {failed ? 'error' : done ? 'check_circle' : 'radio_button_unchecked'}
                    </span>
                  )}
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
            <Progress value={progressPct} label="Exploration report progress" />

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
                      className="dta-press inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface border border-light-outline dark:border-dark-outline font-label text-label-sm"
                    >
                      <span>Back to Dashboard</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleRetry}
                      className="dta-press inline-flex items-center gap-1.5 px-4 py-1.5 bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border border-light-outline dark:border-dark-outline font-label text-label-sm"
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
                    className={`group dta-press inline-flex items-center gap-1.5 px-3.5 py-1.5 border font-label text-label-sm ${
                      isReady
                        ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border-light-outline dark:border-dark-outline'
                        : 'bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface-muted dark:text-dark-on-surface-muted border-light-outline-subtle dark:border-dark-outline-subtle cursor-not-allowed'
                    }`}
                  >
                    <span>{isReady ? 'Open Report' : 'Preparing...'}</span>
                    <span
                      className="material-symbols-outlined text-[15px]"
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
