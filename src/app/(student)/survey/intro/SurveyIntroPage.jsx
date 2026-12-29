'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { BrandMark } from '@/src/components/BrandMark';
import { TestNote } from '@/src/components/TestBanner';
import { ThemeToggle } from '@/src/components/ThemeToggle';
import { startSurvey } from '@/src/lib/assessment-client';

const STAGES = [
  {
    key: 'discover',
    step: 1,
    title: 'Discover Your Interests.',
    label: 'Discover Your Interests:',
    copy: 'Share what naturally catches your attention—from shaping visual experiences to solving puzzles behind the scenes.',
    icon: 'lightbulb',
    badgeClasses: 'bg-light-milestone text-light-on-milestone',
  },
  {
    key: 'style',
    step: 2,
    title: 'Understand Your Working Style.',
    label: 'Understand Your Working Style:',
    copy: 'Reflect on how you prefer to collaborate, learn, and make decisions when tackling open-ended problems.',
    icon: 'tune',
    badgeClasses: 'bg-light-tertiary text-light-on-tertiary',
  },
  {
    key: 'explore',
    step: 3,
    title: 'Explore Further.',
    label: 'Explore Further:',
    copy: 'Dive into adaptive follow-up prompts that may adjust based on your previous responses across up to 50 questions.',
    icon: 'explore',
    badgeClasses: 'bg-light-primary text-light-on-primary',
  },
  {
    key: 'refine',
    step: 4,
    title: 'Refine Your Direction.',
    label: 'Refine Your Direction:',
    copy: 'Compare closer-fit themes and use Skip or "Not tried yet" anytime—there are no right or wrong preferences.',
    icon: 'track_changes',
    badgeClasses: 'bg-light-primary-container text-light-on-primary-container',
  },
  {
    key: 'connect',
    step: 5,
    title: 'Connect the Dots.',
    label: 'Connect the Dots:',
    copy: 'Review descriptive direction groups across 16 technology career directions to guide what you explore next.',
    icon: 'flag',
    badgeClasses: 'bg-light-secondary text-light-on-secondary',
  },
];

const REASSURANCES = [
  {
    icon: 'code_off',
    text: 'No programming needed',
    bg: 'bg-light-secondary text-light-on-secondary',
  },
  {
    icon: 'sentiment_satisfied',
    text: 'No right or wrong preferences',
    bg: 'bg-light-milestone text-light-on-milestone',
  },
  {
    icon: 'alt_route',
    text: 'Up to 50 adaptive questions',
    bg: 'bg-light-tertiary text-light-on-tertiary',
  },
];

const STAGE_ORDER = ['discover', 'style', 'explore', 'refine', 'connect'];

/** `consent` is the approved consent text, or null in the beta, where the notice for registration counts. `cooldownDays` is the wait afterwards. */
export const SurveyIntroPage = ({ consent, cooldownDays }) => {
  const router = useRouter();
  const [activeStage, setActiveStage] = useState('discover');
  const [autoHighlight, setAutoHighlight] = useState(true);
  const [isLaunching, setIsLaunching] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [message, setMessage] = useState('');

  // Sequentially highlight all 5 stages until the user selects one
  useEffect(() => {
    if (!autoHighlight) return;
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }

    const timer = window.setInterval(() => {
      setActiveStage((prev) => {
        const idx = STAGE_ORDER.indexOf(prev);
        return STAGE_ORDER[(idx + 1) % STAGE_ORDER.length];
      });
    }, 2000);

    return () => window.clearInterval(timer);
  }, [autoHighlight]);

  const activeIndex = STAGES.findIndex((s) => s.key === activeStage);
  const currentStage = STAGES[activeIndex] || STAGES[0];

  const handleSelectStage = (stage) => {
    setAutoHighlight(false);
    setActiveStage(stage);
  };

  const handleStartJourney = async () => {
    if (isLaunching) return;
    if (!agreed) {
      setMessage('Please tick the box first, or go back if you would rather not take part.');
      return;
    }
    setMessage('');
    setIsLaunching(true);
    // The server returns the survey in progress if there is one, so a repeated click cannot start two.
    const { data, error } = await startSurvey(consent?.version);
    if (data) {
      router.push(`/survey/${data.attemptId}`);
      return;
    }
    setIsLaunching(false);
    setMessage(error.message);
    // The notice changed, or a survey ended in another window, after this page was opened. The server now shows that instead.
    if (error.code === 'CONSENT_REQUIRED' || error.code === 'SURVEY_COOLDOWN') router.refresh();
  };

  const progressRatio = STAGES.length > 1 ? activeIndex / (STAGES.length - 1) : 0;

  return (
    <div className="dta-page-transition min-h-(--dta-screen) flex flex-col">
      {/* Compact Top Header */}
      <header className="w-full shrink-0 border-b-2 border-light-outline dark:border-dark-outline bg-light-surface dark:bg-dark-surface">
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
      <main className="flex-1 max-w-5xl w-full mx-auto px-gutter-md md:px-page-margin py-3 lg:py-[clamp(8px,1.5dvh,20px)] flex flex-col justify-center gap-3 lg:gap-[clamp(10px,1.6dvh,18px)]">
        {/* Compact Hero Split */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-6 items-center">
          <div className="lg:col-span-6 flex flex-col gap-2.5 lg:gap-3">
            <p className="font-mono text-mono-sm uppercase tracking-wider text-light-primary-text dark:text-dark-primary">
              Career Compass Test
            </p>
            <h1 className="font-display text-[28px] leading-[1.12] sm:text-[34px] lg:text-[clamp(1.8rem,2.5vw,2.35rem)] text-light-on-surface dark:text-dark-on-surface text-balance">
              Ready to discover your path?
            </h1>
            <p className="font-body text-body-md lg:text-[15px] lg:leading-[1.45] text-light-on-surface-muted dark:text-dark-on-surface-muted max-w-xl text-pretty">
              Explore up to 50 questions across 5 stages. Later questions may depend on your previous responses, no
              programming knowledge is required, and there are no right or wrong preferences.
            </p>

            {/* Compact 3-Trait Reassurance Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
              {REASSURANCES.map((item) => (
                <div
                  key={item.text}
                  className="flex items-center gap-2 px-2.5 py-2 rounded-md bg-light-surface-container dark:bg-dark-surface-container border-2 border-light-outline dark:border-dark-outline dta-shadow-sm"
                >
                  <span
                    className={`inline-flex items-center justify-center w-6 h-6 rounded-sm ${item.bg} border border-light-outline shrink-0`}
                  >
                    <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                      {item.icon}
                    </span>
                  </span>
                  <span className="font-body text-[12px] leading-tight font-medium text-light-on-surface dark:text-dark-on-surface">
                    {item.text}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* 5-Stage Animated Career Journey Illustration Card */}
          <div className="lg:col-span-6">
            <div className="bg-light-surface-container dark:bg-dark-surface-container border-2 border-light-outline dark:border-dark-outline rounded-xl p-3 lg:p-3.5 dta-shadow-md flex flex-col gap-2">
              <svg
                className="w-full h-36 lg:h-[clamp(112px,17dvh,156px)]"
                viewBox="0 0 380 160"
                fill="none"
                aria-label="Animated five-stage career journey connecting Discover Your Interests, Understand Your Working Style, Explore Further, Refine Your Direction, and Connect the Dots"
              >
                {/* Subtle alignment grid dots */}
                <circle cx="24" cy="18" r="2" fill="#C1C4E9" />
                <circle cx="190" cy="18" r="2" fill="#C1C4E9" />
                <circle cx="356" cy="18" r="2" fill="#C1C4E9" />
                <circle cx="24" cy="142" r="2" fill="#C1C4E9" />
                <circle cx="190" cy="142" r="2" fill="#C1C4E9" />
                <circle cx="356" cy="142" r="2" fill="#C1C4E9" />

                {/* Fine outer & lower hairline guide curves */}
                <path
                  d="M38 104 Q190 8, 342 104"
                  pathLength="100"
                  className="dta-hairline-draw stroke-light-outline/20 dark:stroke-dark-outline/30"
                  strokeWidth="1.1"
                  strokeLinecap="round"
                />
                <path
                  d="M38 104 Q190 156, 342 104"
                  className="dta-hairline-dash-slow stroke-light-outline/20 dark:stroke-dark-outline/28"
                  strokeWidth="1.1"
                  strokeLinecap="round"
                />
                <path
                  d="M38 104 Q190 156, 342 104"
                  pathLength="100"
                  style={{ animationDelay: '1.2s' }}
                  className="dta-hairline-trace-slow stroke-[#4EA8FF]"
                  strokeWidth="1.4"
                  strokeLinecap="round"
                />

                {/* Continuous 5-stage moving pathway curve */}
                <path
                  id="intro-five-stage-curve"
                  className="dta-path-line"
                  d="M38 104 C68 104, 82 54, 114 54 C146 54, 158 106, 190 106 C222 106, 234 54, 266 54 C298 54, 312 104, 342 104"
                  stroke="#FF6B35"
                  strokeWidth="3.2"
                  strokeLinecap="round"
                />
                <path
                  d="M38 104 C68 104, 82 54, 114 54 C146 54, 158 106, 190 106 C222 106, 234 54, 266 54 C298 54, 312 104, 342 104"
                  pathLength="100"
                  className="dta-hairline-trace stroke-[#FFE066]"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                />

                {/* Two staggered travelling pulses flowing continuously across all 5 stages */}
                <circle className="dta-motion-el" r="4" fill="#FF6B35" stroke="#1B1F3B" strokeWidth="1.6">
                  <animateMotion dur="4.2s" repeatCount="indefinite">
                    <mpath href="#intro-five-stage-curve" />
                  </animateMotion>
                </circle>
                <circle className="dta-motion-el" r="3.5" fill="#4EA8FF" stroke="#1B1F3B" strokeWidth="1.5">
                  <animateMotion dur="4.2s" begin="2.1s" repeatCount="indefinite">
                    <mpath href="#intro-five-stage-curve" />
                  </animateMotion>
                </circle>

                {/* Accent shapes */}
                <circle cx="76" cy="40" r="5" fill="#FF5C7A" stroke="#1B1F3B" strokeWidth="2" className="dta-float" />
                <g className="dta-float-alt dta-loop-delay-1">
                  <rect
                    x="298"
                    y="32"
                    width="11"
                    height="11"
                    rx="3"
                    fill="#FFE066"
                    stroke="#1B1F3B"
                    strokeWidth="2"
                    transform="rotate(14 303 37)"
                  />
                </g>

                {/* Stage 1: Discover Your Interests (Compass) — permanently mounted orbitals */}
                <g className="cursor-pointer" onClick={() => handleSelectStage('discover')}>
                  <circle
                    cx="38"
                    cy="104"
                    r="24"
                    className="dta-hairline-orbit stroke-light-outline/30 dark:stroke-dark-outline/40"
                    strokeWidth="1.1"
                    strokeDasharray="3 4"
                    style={{
                      opacity: activeStage === 'discover' ? 0.95 : 0.3,
                      transition: 'opacity 250ms ease-out',
                    }}
                  />
                  <circle
                    cx="38"
                    cy="104"
                    r="21"
                    className="dta-pulse-ring stroke-[#FFE066]"
                    strokeWidth="2.2"
                    style={{
                      opacity: activeStage === 'discover' ? 1 : 0,
                      transition: 'opacity 250ms ease-out',
                    }}
                  />
                  <circle cx="38" cy="104" r="18" fill="#FFE066" stroke="#1B1F3B" strokeWidth="2.5" />
                  <polygon
                    className="dta-compass-needle"
                    points="38,91 42,104 38,117 34,104"
                    fill="#FF6B35"
                    stroke="#1B1F3B"
                    strokeWidth="1.8"
                    strokeLinejoin="round"
                  />
                  <circle cx="38" cy="104" r="2.8" fill="#FFF8F0" stroke="#1B1F3B" strokeWidth="1.5" />
                </g>

                {/* Stage 2: Understand Your Working Style (Sliders) */}
                <g className="cursor-pointer" onClick={() => handleSelectStage('style')}>
                  <circle
                    cx="114"
                    cy="54"
                    r="24"
                    className="dta-hairline-orbit-rev stroke-light-outline/30 dark:stroke-dark-outline/40"
                    strokeWidth="1.1"
                    strokeDasharray="3 4"
                    style={{
                      opacity: activeStage === 'style' ? 0.95 : 0.3,
                      transition: 'opacity 250ms ease-out',
                    }}
                  />
                  <circle
                    cx="114"
                    cy="54"
                    r="21"
                    className="dta-pulse-ring stroke-[#4EA8FF]"
                    strokeWidth="2.2"
                    style={{
                      opacity: activeStage === 'style' ? 1 : 0,
                      transition: 'opacity 250ms ease-out',
                    }}
                  />
                  <g className="dta-float">
                    <rect
                      x="96"
                      y="36"
                      width="36"
                      height="36"
                      rx="9"
                      fill="#4EA8FF"
                      stroke="#1B1F3B"
                      strokeWidth="2.5"
                    />
                    <line x1="104" y1="47" x2="124" y2="47" stroke="#1B1F3B" strokeWidth="2" strokeLinecap="round" />
                    <circle cx="110" cy="47" r="3" fill="#FFF8F0" stroke="#1B1F3B" strokeWidth="1.6" />
                    <line x1="104" y1="54" x2="124" y2="54" stroke="#1B1F3B" strokeWidth="2" strokeLinecap="round" />
                    <circle cx="119" cy="54" r="3" fill="#FFE066" stroke="#1B1F3B" strokeWidth="1.6" />
                    <line x1="104" y1="61" x2="124" y2="61" stroke="#1B1F3B" strokeWidth="2" strokeLinecap="round" />
                    <circle cx="113" cy="61" r="3" fill="#6EE7B7" stroke="#1B1F3B" strokeWidth="1.6" />
                  </g>
                </g>

                {/* Stage 3: Explore Further (Signal Lens) */}
                <g className="cursor-pointer" onClick={() => handleSelectStage('explore')}>
                  <circle
                    cx="190"
                    cy="106"
                    r="24"
                    className="dta-hairline-orbit stroke-light-outline/30 dark:stroke-dark-outline/40"
                    strokeWidth="1.1"
                    strokeDasharray="3 4"
                    style={{
                      opacity: activeStage === 'explore' ? 0.95 : 0.3,
                      transition: 'opacity 250ms ease-out',
                    }}
                  />
                  <circle
                    cx="190"
                    cy="106"
                    r="21"
                    className="dta-pulse-ring stroke-[#FF6B35]"
                    strokeWidth="2.2"
                    style={{
                      opacity: activeStage === 'explore' ? 1 : 0,
                      transition: 'opacity 250ms ease-out',
                    }}
                  />
                  <circle cx="190" cy="106" r="18" fill="#FF6B35" stroke="#1B1F3B" strokeWidth="2.5" />
                  <circle
                    cx="190"
                    cy="106"
                    r="7.5"
                    fill="#FFF8F0"
                    stroke="#1B1F3B"
                    strokeWidth="2"
                    className="dta-node-pulse"
                  />
                  <circle cx="190" cy="106" r="2.8" fill="#1B1F3B" />
                </g>

                {/* Stage 4: Refine Your Direction (Target) */}
                <g className="cursor-pointer" onClick={() => handleSelectStage('refine')}>
                  <circle
                    cx="266"
                    cy="54"
                    r="24"
                    className="dta-hairline-orbit-rev stroke-light-outline/30 dark:stroke-dark-outline/40"
                    strokeWidth="1.1"
                    strokeDasharray="3 4"
                    style={{
                      opacity: activeStage === 'refine' ? 0.95 : 0.3,
                      transition: 'opacity 250ms ease-out',
                    }}
                  />
                  <circle
                    cx="266"
                    cy="54"
                    r="21"
                    className="dta-pulse-ring stroke-[#FF5C7A]"
                    strokeWidth="2.2"
                    style={{
                      opacity: activeStage === 'refine' ? 1 : 0,
                      transition: 'opacity 250ms ease-out',
                    }}
                  />
                  <g className="dta-float-alt">
                    <circle cx="266" cy="54" r="18" fill="#FFF8F0" stroke="#1B1F3B" strokeWidth="2.5" />
                    <circle cx="266" cy="54" r="11.5" fill="#FF5C7A" stroke="#1B1F3B" strokeWidth="2" />
                    <circle
                      cx="266"
                      cy="54"
                      r="5"
                      fill="#FFE066"
                      stroke="#1B1F3B"
                      strokeWidth="1.8"
                      className="dta-node-pulse"
                    />
                  </g>
                </g>

                {/* Stage 5: Connect the Dots (Flag) */}
                <g className="cursor-pointer" onClick={() => handleSelectStage('connect')}>
                  <circle
                    cx="342"
                    cy="104"
                    r="25"
                    className="dta-hairline-orbit stroke-light-outline/30 dark:stroke-dark-outline/40"
                    strokeWidth="1.1"
                    strokeDasharray="3 4"
                    style={{
                      opacity: activeStage === 'connect' ? 0.95 : 0.3,
                      transition: 'opacity 250ms ease-out',
                    }}
                  />
                  <circle
                    cx="342"
                    cy="104"
                    r="22"
                    className="dta-pulse-ring stroke-[#6EE7B7]"
                    strokeWidth="2.2"
                    style={{
                      opacity: activeStage === 'connect' ? 1 : 0,
                      transition: 'opacity 250ms ease-out',
                    }}
                  />
                  <rect
                    x="323"
                    y="85"
                    width="38"
                    height="38"
                    rx="10"
                    fill="#6EE7B7"
                    stroke="#1B1F3B"
                    strokeWidth="2.5"
                  />
                  <line x1="335" y1="115" x2="335" y2="93" stroke="#1B1F3B" strokeWidth="2.4" strokeLinecap="round" />
                  <polygon
                    className="dta-flag-wave"
                    points="337,94 352,99 337,104"
                    fill="#FF6B35"
                    stroke="#1B1F3B"
                    strokeWidth="1.8"
                    strokeLinejoin="round"
                  />
                </g>

                {/* Compact numeric stage markers beneath each node */}
                <text
                  x="38"
                  y="138"
                  textAnchor="middle"
                  fill="currentColor"
                  className="fill-light-on-surface-muted dark:fill-dark-on-surface-muted"
                  fontFamily="Space Mono, monospace"
                  fontSize="9.5"
                  fontWeight="700"
                >
                  01
                </text>
                <text
                  x="114"
                  y="88"
                  textAnchor="middle"
                  fill="currentColor"
                  className="fill-light-on-surface-muted dark:fill-dark-on-surface-muted"
                  fontFamily="Space Mono, monospace"
                  fontSize="9.5"
                  fontWeight="700"
                >
                  02
                </text>
                <text
                  x="190"
                  y="140"
                  textAnchor="middle"
                  fill="currentColor"
                  className="fill-light-on-surface-muted dark:fill-dark-on-surface-muted"
                  fontFamily="Space Mono, monospace"
                  fontSize="9.5"
                  fontWeight="700"
                >
                  03
                </text>
                <text
                  x="266"
                  y="88"
                  textAnchor="middle"
                  fill="currentColor"
                  className="fill-light-on-surface-muted dark:fill-dark-on-surface-muted"
                  fontFamily="Space Mono, monospace"
                  fontSize="9.5"
                  fontWeight="700"
                >
                  04
                </text>
                <text
                  x="342"
                  y="138"
                  textAnchor="middle"
                  fill="currentColor"
                  className="fill-light-on-surface-muted dark:fill-dark-on-surface-muted"
                  fontFamily="Space Mono, monospace"
                  fontSize="9.5"
                  fontWeight="700"
                >
                  05
                </text>
              </svg>

              <div className="px-3 py-2 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container-low border-2 border-light-outline dark:border-dark-outline flex items-center gap-2">
                <span
                  className="material-symbols-outlined text-[18px] text-light-on-surface dark:text-dark-tertiary shrink-0"
                  aria-hidden="true"
                >
                  alt_route
                </span>
                <p className="font-body text-[13px] leading-snug text-light-on-surface dark:text-dark-on-surface">
                  <strong className="font-title">Adaptive flow:</strong> Later questions may depend on your previous
                  responses.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Integrated Compact Horizontal 5-Stage Journey Selector */}
        <section
          className="bg-light-surface-container dark:bg-dark-surface-container border-2 border-light-outline dark:border-dark-outline rounded-xl p-3.5 lg:p-4 dta-shadow-md flex flex-col gap-3"
          aria-label="Test journey stages"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h2 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                Five-Stage Discovery Journey
              </h2>
              <span className="font-mono text-mono-sm text-light-on-surface-muted dark:text-dark-on-surface-muted hidden sm:inline">
                · up to 50 questions
              </span>
            </div>
            <span className="font-mono text-mono-sm text-light-on-surface-muted dark:text-dark-on-surface-muted tabular-nums">
              Stage {currentStage.step} of {STAGES.length}
            </span>
          </div>

          {/* Horizontal Pathway Track + 5 Stage Selectors */}
          <div className="relative">
            {/* Desktop connecting animated pathway + travelling hairline trace behind buttons */}
            <div
              className="hidden md:block absolute top-1/2 left-[10%] right-[10%] -translate-y-1/2 h-5 pointer-events-none"
              aria-hidden="true"
            >
              <svg className="w-full h-full" viewBox="0 0 500 20" preserveAspectRatio="none" fill="none">
                <line
                  x1="0"
                  y1="10"
                  x2="500"
                  y2="10"
                  className="dta-hairline-dash stroke-light-outline-subtle dark:stroke-dark-outline-subtle"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                />
                <line
                  x1="0"
                  y1="10"
                  x2="500"
                  y2="10"
                  pathLength="100"
                  className="dta-hairline-trace stroke-[#FF6B35]"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </svg>
              <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-1.5 rounded-full overflow-hidden">
                <div
                  style={{ transform: `scaleX(${progressRatio})` }}
                  className="h-full w-full bg-light-primary dark:bg-dark-primary origin-left transition-transform duration-progress-fill ease-progress-fill"
                />
              </div>
            </div>

            {/* Mobile vertical hairline progression line behind stacked stage cards */}
            <div className="md:hidden absolute top-6 bottom-6 left-7 w-3 pointer-events-none" aria-hidden="true">
              <svg className="w-full h-full" viewBox="0 0 12 240" preserveAspectRatio="none" fill="none">
                <line
                  x1="6"
                  y1="0"
                  x2="6"
                  y2="240"
                  className="dta-hairline-dash stroke-light-outline-subtle dark:stroke-dark-outline-subtle"
                  strokeWidth="1.4"
                />
                <line
                  x1="6"
                  y1="0"
                  x2="6"
                  y2="240"
                  pathLength="100"
                  className="dta-hairline-trace stroke-[#FF6B35]"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />
              </svg>
            </div>

            <div
              className="relative z-10 grid grid-cols-1 md:grid-cols-5 gap-2 lg:gap-2.5"
              role="tablist"
              aria-label="Journey stages"
            >
              {STAGES.map((stage, idx) => {
                const isActive = stage.key === activeStage;

                return (
                  <button
                    key={stage.key}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => handleSelectStage(stage.key)}
                    className={`dta-press text-left px-3 py-2 md:px-2.5 md:py-2.5 rounded-lg border-2 border-light-outline dark:border-dark-outline flex md:flex-col items-center md:items-start gap-2.5 md:gap-2 ${
                      isActive
                        ? 'bg-light-primary-container dark:bg-dark-surface-container-high dta-shadow-md'
                        : 'bg-light-surface-container-low dark:bg-dark-surface-container-low dta-shadow-sm'
                    }`}
                  >
                    <div className="flex items-center justify-between md:w-full gap-2 shrink-0">
                      <span
                        className={`inline-flex items-center justify-center w-8 h-8 rounded-md border-2 border-light-outline shrink-0 ${stage.badgeClasses}`}
                      >
                        <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                          {stage.icon}
                        </span>
                      </span>
                      <span className="hidden md:inline font-mono text-[11px] text-light-on-surface-muted dark:text-dark-on-surface-muted tabular-nums">
                        {String(stage.step).padStart(2, '0')}
                      </span>
                    </div>
                    <div className="flex flex-col min-w-0">
                      <span className="font-title text-[13px] leading-[1.25] text-light-on-surface dark:text-dark-on-surface">
                        {stage.title}
                      </span>
                      <span className="font-mono text-[10px] mt-0.5 text-light-on-surface-muted dark:text-dark-on-surface-muted">
                        {isActive ? 'Highlighted' : idx < activeIndex ? 'Ready' : 'Upcoming'}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Smooth Transition Preview Description */}
          <div className="px-3 py-2 rounded-md bg-light-milestone dark:bg-dark-surface-container-low border-2 border-light-outline dark:border-dark-outline flex items-center gap-2 min-h-[42px]">
            <span
              className="material-symbols-outlined text-[18px] text-light-on-milestone dark:text-dark-milestone shrink-0"
              aria-hidden="true"
            >
              route
            </span>
            <p className="font-body text-[14px] leading-snug text-light-on-milestone dark:text-dark-on-surface">
              <strong className="font-title">{currentStage.label}</strong> {currentStage.copy}
            </p>
          </div>
        </section>

        {/* What the student agrees to before the first question */}
        <section className="shrink-0 flex flex-col gap-1.5" aria-label="Before you start">
          {!consent && <TestNote>No expert has reviewed the questions yet. Do not use the results to choose a career.</TestNote>}
          {consent && (
            <ul className="list-disc pl-5 font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">
              {consent.statements.map((statement) => (
                <li key={statement}>{statement}</li>
              ))}
            </ul>
          )}
          {cooldownDays > 0 && (
            <p className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
              Take your time: you can pause and come back within 30 days. Once this test ends, also when you finish it early, your next one can start {cooldownDays} {cooldownDays === 1 ? 'day' : 'days'} later.
            </p>
          )}
          <label className="flex items-start gap-2.5 font-body text-body-sm text-light-on-surface dark:text-dark-on-surface cursor-pointer">
            <input
              type="checkbox"
              checked={agreed}
              onChange={(e) => {
                setAgreed(e.target.checked);
                setMessage('');
              }}
              className="mt-0.5 w-5 h-5 shrink-0 accent-light-primary dark:accent-dark-primary"
            />
            <span>
              {consent
                ? 'I have read this and I agree to take part.'
                : 'I understand that this is a beta, that no expert has reviewed its questions, and that its results are not career advice.'}
            </span>
          </label>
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
            className="dta-press shrink-0 inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface border-2 border-light-outline dark:border-dark-outline dta-shadow-md transition-transform duration-button-press ease-button-press whitespace-nowrap"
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
            className={`dta-press shrink-0 inline-flex items-center justify-center gap-2 px-7 py-2.5 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border-2 border-light-outline dark:border-dark-outline transition-all duration-150 ease-button-press whitespace-nowrap ${
              isLaunching ? 'translate-x-[3px] translate-y-[3px] scale-[0.98] shadow-none' : 'dta-shadow-md'
            }`}
          >
            <span className="font-label text-label-lg">{isLaunching ? 'Launching...' : 'Start My Journey'}</span>
            <span
              className={`material-symbols-outlined text-[18px] transition-transform duration-150 ${
                isLaunching ? 'translate-x-1.5' : ''
              }`}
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
