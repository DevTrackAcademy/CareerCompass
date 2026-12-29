'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { BrandMark } from '@/src/components/BrandMark';
import { ThemeToggle } from '@/src/components/ThemeToggle';

const TRACK_PREVIEWS = {
  frontend: {
    label: 'Frontend & UI:',
    copy: 'Love visual craft and instant feedback? Build interactive interfaces people actually enjoy using.',
  },
  backend: {
    label: 'Backend & APIs:',
    copy: 'Enjoy logic, data flow, and speed? Power the servers and databases behind modern apps.',
  },
  systems: {
    label: 'System Design:',
    copy: 'Curious how apps scale to millions? Architect reliable, high-throughput systems.',
  },
  aiml: {
    label: 'AI & ML:',
    copy: 'Fascinated by intelligent tools? Train, evaluate, and ship practical AI features.',
  },
};

export const LandingPage = () => {
  const router = useRouter();
  const [activeTrack, setActiveTrack] = useState('frontend');

  // The registration page sends signed-in visitors on to their dashboard.
  const handleDiscoverClick = () => router.push('/signup');

  const trackButtons = [
    {
      key: 'frontend',
      label: 'Frontend & UI',
      dotClass: 'rounded-sm bg-brand-orange',
    },
    {
      key: 'backend',
      label: 'Backend & APIs',
      dotClass: 'rounded-full bg-brand-sky',
    },
    {
      key: 'systems',
      label: 'System Design',
      dotClass: 'rounded-sm bg-brand-mint',
    },
    { key: 'aiml', label: 'AI & ML', dotClass: 'rounded-full bg-brand-gold' },
  ];

  const activePreview = TRACK_PREVIEWS[activeTrack];

  return (
    <div id="top" className="dta-page-transition min-h-screen flex flex-col">
      {/* Top Site Navigation */}
      <header className="w-full border-b-2 border-light-outline dark:border-dark-outline bg-light-surface dark:bg-dark-surface">
        <div className="max-w-6xl mx-auto px-gutter-md md:px-page-margin py-gutter-md flex items-center justify-between gap-gutter-sm sm:gap-gutter-md">
          <BrandMark to="/" hideSubtitleOnMobile symbolWhenNarrow />

          <nav className="flex items-center gap-1 sm:gap-gutter-md shrink-0 min-w-0" aria-label="Primary navigation">
            <ThemeToggle className="w-9 h-9 sm:w-10 sm:h-10" />

            <button
              type="button"
              onClick={() => router.push('/login')}
              className="dta-press shrink-0 inline-flex items-center justify-center px-2.5 sm:px-gutter-md py-2 rounded-full bg-transparent text-light-on-surface dark:text-dark-on-surface border-2 border-transparent hover:border-light-outline dark:hover:border-dark-outline hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high transition-colors duration-button-press"
            >
              <span className="font-label text-label-lg">Login</span>
            </button>

            <button
              type="button"
              onClick={() => router.push('/signup')}
              className="dta-press shrink-0 inline-flex items-center justify-center px-3 sm:px-gutter-lg py-2 sm:py-2.5 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border-2 border-light-outline dark:border-dark-outline dta-shadow-md transition-transform duration-button-press ease-button-press"
            >
              <span className="font-label text-label-lg">Get Started</span>
            </button>
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1">
        {/* Hero Section: Asymmetric Desktop Grid */}
        <section className="max-w-6xl mx-auto px-gutter-md md:px-page-margin py-section md:py-stage-pad">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl lg:gap-section items-center">
            {/* Left Column: Copy & Primary CTA */}
            <div className="lg:col-span-7 flex flex-col items-start gap-gutter-lg">
              <span
                className="inline-flex items-center gap-gutter-sm px-3.5 py-1.5 rounded-full bg-light-secondary dark:bg-dark-secondary text-light-on-secondary dark:text-dark-on-secondary border-2 border-light-outline dark:border-dark-outline dta-shadow-sm"
                role="status"
              >
                <span
                  className="w-2.5 h-2.5 rounded-full bg-light-on-secondary dark:bg-dark-on-secondary"
                  aria-hidden="true"
                />
                <span className="font-label text-label-sm">Free to use • No coding experience required</span>
              </span>

              <h1 className="font-display text-display-lg-mobile md:text-display-lg text-light-on-surface dark:text-dark-on-surface text-balance">
                Not sure where to start? Let&apos;s find your path.
              </h1>

              <p className="font-body text-body-lg text-light-on-surface-muted dark:text-dark-on-surface-muted max-w-prose text-pretty">
                Career Compass is a free career discovery journey by DevTrack Academy that helps you explore 16 technology
                career directions. Instead of a stressful exam, answer thoughtful, plain-English prompts to see which
                paths fit how you naturally think and work.
              </p>

              <div className="flex flex-wrap items-center gap-gutter-md pt-gutter-xs">
                <button
                  type="button"
                  onClick={handleDiscoverClick}
                  className="group dta-press inline-flex items-center justify-center gap-gutter-sm px-gutter-xl py-4 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border-2 border-light-outline dark:border-dark-outline dta-shadow-md"
                >
                  <span className="font-label text-label-lg">Discover My Path</span>
                  <span
                    className="material-symbols-outlined text-[20px] transition-transform duration-150 group-hover:translate-x-1"
                    aria-hidden="true"
                  >
                    arrow_forward
                  </span>
                </button>

                <div className="inline-flex items-center gap-gutter-xs px-gutter-sm py-1.5 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-subtle dark:border-dark-outline-subtle">
                  <span className="font-mono text-mono-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
                    Free • 16 career directions
                  </span>
                </div>
              </div>
            </div>

            {/* Right Column: Creative Career Paths Constellation */}
            <div className="lg:col-span-5">
              <div className="relative bg-light-surface-container dark:bg-dark-surface-container border-2 border-light-outline dark:border-dark-outline rounded-xl p-gutter-lg dta-shadow-lg">
                <div className="flex items-center justify-between gap-gutter-sm pb-gutter-md mb-gutter-md border-b-2 border-light-outline-subtle dark:border-dark-outline-subtle">
                  <span className="font-mono text-mono-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
                    INTERACTIVE PATH MAP
                  </span>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-light-milestone dark:bg-dark-milestone text-light-on-milestone dark:text-dark-on-milestone border border-light-outline dark:border-dark-outline">
                    <span className="font-label text-label-sm">Tap a track</span>
                  </span>
                </div>

                {/* Clean 2D Interactive Pathways connecting Center "YOU" to 4 Career Domains */}
                <svg className="w-full h-44 pointer-events-none" viewBox="0 0 360 176" fill="none" aria-hidden="true">
                  {/* All 4 dashed career pathways — continuous outward flow, uniform speed */}
                  <path
                    id="landing-path-frontend"
                    className="dta-path-line stroke-[#DF460E] dark:stroke-[#FF6B35]"
                    d="M180 88 C130 88, 110 38, 64 38"
                    strokeWidth={activeTrack === 'frontend' ? '4.5' : '4'}
                    strokeLinecap="round"
                  />
                  <path
                    id="landing-path-backend"
                    className="dta-path-line stroke-[#1272D9] dark:stroke-[#4EA8FF]"
                    d="M180 88 C230 88, 250 38, 296 38"
                    strokeWidth={activeTrack === 'backend' ? '4.5' : '4'}
                    strokeLinecap="round"
                  />
                  <path
                    id="landing-path-systems"
                    className="dta-path-line stroke-[#0F9666] dark:stroke-[#6EE7B7]"
                    d="M180 88 C130 88, 110 138, 64 138"
                    strokeWidth={activeTrack === 'systems' ? '4.5' : '4'}
                    strokeLinecap="round"
                  />
                  <path
                    id="landing-path-aiml"
                    className="dta-path-line stroke-[#C78F00] dark:stroke-[#FFE066]"
                    d="M180 88 C230 88, 250 138, 296 138"
                    strokeWidth={activeTrack === 'aiml' ? '4.5' : '4'}
                    strokeLinecap="round"
                  />

                  {/* Subtle 1.5px hairline travelling highlights along the 4 pathways */}
                  <path
                    d="M180 88 C130 88, 110 38, 64 38"
                    pathLength="100"
                    style={{
                      opacity: activeTrack === 'frontend' ? 0.95 : 0.4,
                      transition: 'opacity 220ms ease-out',
                    }}
                    className="dta-hairline-trace stroke-[#DF460E] dark:stroke-[#FF6B35]"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                  />
                  <path
                    d="M180 88 C230 88, 250 38, 296 38"
                    pathLength="100"
                    style={{
                      opacity: activeTrack === 'backend' ? 0.95 : 0.4,
                      animationDelay: '0.85s',
                      transition: 'opacity 220ms ease-out',
                    }}
                    className="dta-hairline-trace stroke-[#1272D9] dark:stroke-[#4EA8FF]"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                  />
                  <path
                    d="M180 88 C130 88, 110 138, 64 138"
                    pathLength="100"
                    style={{
                      opacity: activeTrack === 'systems' ? 0.95 : 0.4,
                      animationDelay: '1.7s',
                      transition: 'opacity 220ms ease-out',
                    }}
                    className="dta-hairline-trace stroke-[#0F9666] dark:stroke-[#6EE7B7]"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                  />
                  <path
                    d="M180 88 C230 88, 250 138, 296 138"
                    pathLength="100"
                    style={{
                      opacity: activeTrack === 'aiml' ? 0.95 : 0.4,
                      animationDelay: '2.55s',
                      transition: 'opacity 220ms ease-out',
                    }}
                    className="dta-hairline-trace stroke-[#C78F00] dark:stroke-[#FFE066]"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                  />

                  {/* Continuous signal pulses flowing along all 4 paths */}
                  <circle className="dta-motion-el" r="4" fill="#FF6B35" stroke="#1B1F3B" strokeWidth="1.5">
                    <animateMotion dur="2.6s" repeatCount="indefinite">
                      <mpath href="#landing-path-frontend" />
                    </animateMotion>
                  </circle>
                  <circle className="dta-motion-el" r="4" fill="#4EA8FF" stroke="#1B1F3B" strokeWidth="1.5">
                    <animateMotion dur="2.6s" begin="0.65s" repeatCount="indefinite">
                      <mpath href="#landing-path-backend" />
                    </animateMotion>
                  </circle>
                  <circle className="dta-motion-el" r="4" fill="#6EE7B7" stroke="#1B1F3B" strokeWidth="1.5">
                    <animateMotion dur="2.6s" begin="1.3s" repeatCount="indefinite">
                      <mpath href="#landing-path-systems" />
                    </animateMotion>
                  </circle>
                  <circle className="dta-motion-el" r="4" fill="#FFE066" stroke="#1B1F3B" strokeWidth="1.5">
                    <animateMotion dur="2.6s" begin="1.95s" repeatCount="indefinite">
                      <mpath href="#landing-path-aiml" />
                    </animateMotion>
                  </circle>

                  {/* Subtle pulsing halo + central YOU node */}
                  <circle
                    cx="180"
                    cy="88"
                    r="29"
                    className="dta-pulse-ring stroke-[#FF6B35] dark:stroke-[#FF6B35]"
                    strokeWidth="2.5"
                  />
                  <g className="dta-node-pulse">
                    <circle cx="180" cy="88" r="26" fill="#FFF8F0" stroke="#1B1F3B" strokeWidth="3" />
                    <text
                      x="180"
                      y="93"
                      textAnchor="middle"
                      fill="#1B1F3B"
                      fontFamily="Space Grotesk, sans-serif"
                      fontWeight="800"
                      fontSize="13"
                    >
                      YOU
                    </text>
                  </g>

                  {/* 4 Gently floating domain icons */}
                  <g className="dta-float">
                    <rect
                      x="44"
                      y="24"
                      width="28"
                      height="28"
                      rx="8"
                      fill="#FF6B35"
                      stroke="#1B1F3B"
                      strokeWidth={activeTrack === 'frontend' ? '3.5' : '2.5'}
                    />
                  </g>
                  <g className="dta-float-alt dta-loop-delay-1">
                    <circle
                      cx="302"
                      cy="38"
                      r="14"
                      fill="#4EA8FF"
                      stroke="#1B1F3B"
                      strokeWidth={activeTrack === 'backend' ? '3.5' : '2.5'}
                    />
                  </g>
                  <g className="dta-float dta-loop-delay-2">
                    <polygon
                      points="58,122 74,150 42,150"
                      fill="#6EE7B7"
                      stroke="#1B1F3B"
                      strokeWidth={activeTrack === 'systems' ? '3.5' : '2.5'}
                      strokeLinejoin="round"
                    />
                  </g>
                  <g className="dta-float-alt dta-loop-delay-3">
                    <rect
                      x="288"
                      y="124"
                      width="28"
                      height="28"
                      rx="14"
                      fill="#FFE066"
                      stroke="#1B1F3B"
                      strokeWidth={activeTrack === 'aiml' ? '3.5' : '2.5'}
                    />
                  </g>
                </svg>

                {/* 4 Clickable Career Domain Pills */}
                <div
                  className="grid grid-cols-2 gap-gutter-sm mt-gutter-sm"
                  role="group"
                  aria-label="Explore career tracks"
                >
                  {trackButtons.map((btn) => {
                    const isSelected = activeTrack === btn.key;
                    return (
                      <button
                        key={btn.key}
                        type="button"
                        onClick={() => setActiveTrack(btn.key)}
                        aria-pressed={isSelected}
                        className={`dta-press flex items-center gap-gutter-sm p-2.5 rounded-md border-2 border-light-outline dark:border-dark-outline dta-shadow-sm text-left ${
                          isSelected
                            ? 'bg-light-primary-container dark:bg-dark-surface-container-high'
                            : 'bg-light-surface-container-low dark:bg-dark-surface-container-low'
                        }`}
                      >
                        <span
                          className={`w-3 h-3 ${btn.dotClass} border border-light-outline shrink-0`}
                          aria-hidden="true"
                        />
                        <span
                          className={`font-label text-label-sm ${
                            isSelected
                              ? 'text-light-on-primary-container dark:text-dark-on-surface'
                              : 'text-light-on-surface dark:text-dark-on-surface'
                          }`}
                        >
                          {btn.label}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <p className="font-mono text-[11px] text-light-on-surface-muted dark:text-dark-on-surface-muted mt-gutter-sm text-center">
                  4 representative examples from 16 technology career directions
                </p>

                {/* Live Track Preview Box */}
                <div className="mt-gutter-sm p-gutter-md rounded-md bg-light-surface-container-low dark:bg-dark-surface-container-low border-2 border-light-outline dark:border-dark-outline flex items-start gap-gutter-sm">
                  <span
                    className="material-symbols-outlined text-[20px] text-light-on-surface dark:text-dark-tertiary shrink-0 mt-0.5"
                    aria-hidden="true"
                  >
                    explore
                  </span>
                  <p className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface text-balance">
                    <strong className="font-title">{activePreview.label}</strong> {activePreview.copy}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Three Simple Stages: Connected Pathway */}
        <section className="border-t-2 border-light-outline dark:border-dark-outline bg-light-surface-container-low dark:bg-dark-surface-container-low py-section md:py-stage-pad">
          <div className="max-w-6xl mx-auto px-gutter-md md:px-page-margin">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-gutter-md mb-gutter-xl">
              <div>
                <h2 className="font-headline text-display-md-mobile md:text-display-md text-light-on-surface dark:text-dark-on-surface">
                  Three simple stages
                </h2>
                <p className="font-body text-body-md text-light-on-surface-muted dark:text-dark-on-surface-muted mt-gutter-xs">
                  From curiosity to your first real project—no prior syntax required.
                </p>
              </div>
              <span className="font-mono text-mono-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
                STAGE 1 → STAGE 2 → STAGE 3
              </span>
            </div>

            <div className="relative grid grid-cols-1 md:grid-cols-3 gap-gutter-lg items-stretch">
              {/* Subtle Desktop Hairline Connector Behind Stage Cards */}
              <div
                className="hidden md:block absolute top-1/2 left-[14%] right-[14%] -translate-y-1/2 h-4 pointer-events-none z-0"
                aria-hidden="true"
              >
                <svg className="w-full h-full" viewBox="0 0 600 16" preserveAspectRatio="none" fill="none">
                  <line
                    x1="0"
                    y1="8"
                    x2="600"
                    y2="8"
                    className="dta-hairline-dash stroke-light-outline/25 dark:stroke-dark-outline/30"
                    strokeWidth="1.4"
                    strokeLinecap="round"
                  />
                  <line
                    x1="0"
                    y1="8"
                    x2="600"
                    y2="8"
                    pathLength="100"
                    className="dta-hairline-trace stroke-[#DF460E] dark:stroke-[#FF6B35]"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                  />
                </svg>
              </div>

              <article className="relative z-10 dta-card-hover group h-full bg-light-surface-container dark:bg-dark-surface-container border-2 border-light-outline dark:border-dark-outline rounded-lg p-gutter-lg dta-shadow-md flex flex-col gap-gutter-md">
                <header className="flex items-center justify-between gap-gutter-sm">
                  <span className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-light-primary text-light-on-primary border-2 border-light-outline dark:border-dark-outline dta-shadow-sm transition-transform duration-150 group-hover:scale-105">
                    <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                      explore
                    </span>
                  </span>
                  <span className="font-mono text-mono-md text-light-on-surface-muted dark:text-dark-on-surface-muted">
                    Step 1
                  </span>
                </header>
                <div className="flex flex-col gap-gutter-xs">
                  <h3 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
                    Discover Yourself
                  </h3>
                  <p className="font-body text-body-md text-light-on-surface-muted dark:text-dark-on-surface-muted">
                    Answer quick, plain-English prompts about how you solve puzzles, what excites you, and how you like
                    to learn.
                  </p>
                </div>
              </article>

              <article className="relative z-10 dta-card-hover group h-full bg-light-surface-container dark:bg-dark-surface-container border-2 border-light-outline dark:border-dark-outline rounded-lg p-gutter-lg dta-shadow-md flex flex-col gap-gutter-md">
                <header className="flex items-center justify-between gap-gutter-sm">
                  <span className="inline-flex items-center justify-center w-11 h-11 rounded-md bg-light-tertiary text-light-on-tertiary border-2 border-light-outline dark:border-dark-outline dta-shadow-sm transition-transform duration-150 group-hover:scale-105">
                    <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                      hub
                    </span>
                  </span>
                  <span className="font-mono text-mono-md text-light-on-surface-muted dark:text-dark-on-surface-muted">
                    Step 2
                  </span>
                </header>
                <div className="flex flex-col gap-gutter-xs">
                  <h3 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
                    Find Your Domain
                  </h3>
                  <p className="font-body text-body-md text-light-on-surface-muted dark:text-dark-on-surface-muted">
                    Explore descriptive direction groups across 16 technology career paths—including Frontend, Backend,
                    System Design, and AI &amp; ML—with clear context.
                  </p>
                </div>
              </article>

              <article className="relative z-10 dta-card-hover group h-full bg-light-surface-container dark:bg-dark-surface-container border-2 border-light-outline dark:border-dark-outline rounded-lg p-gutter-lg dta-shadow-md flex flex-col gap-gutter-md">
                <header className="flex items-center justify-between gap-gutter-sm">
                  <span className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-light-secondary text-light-on-secondary border-2 border-light-outline dark:border-dark-outline dta-shadow-sm transition-transform duration-150 group-hover:scale-105">
                    <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                      rocket_launch
                    </span>
                  </span>
                  <span className="font-mono text-mono-md text-light-on-surface-muted dark:text-dark-on-surface-muted">
                    Step 3
                  </span>
                </header>
                <div className="flex flex-col gap-gutter-xs">
                  <h3 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
                    Start Your Journey
                  </h3>
                  <p className="font-body text-body-md text-light-on-surface-muted dark:text-dark-on-surface-muted">
                    Jump straight into hands-on DevTrack Academy workshops, in-browser coding labs, and guided portfolio
                    projects.
                  </p>
                </div>
              </article>
            </div>
          </div>
        </section>

        {/* Bottom Invitation Band */}
        <section className="max-w-6xl mx-auto px-gutter-md md:px-page-margin py-section">
          <div className="bg-light-milestone dark:bg-dark-surface-container border-2 border-light-outline dark:border-dark-outline rounded-xl p-gutter-lg md:p-gutter-xl dta-shadow-lg flex flex-col md:flex-row items-start md:items-center justify-between gap-gutter-lg">
            <div className="flex flex-col gap-gutter-xs">
              <h2 className="font-headline text-headline-md md:text-headline-lg text-light-on-milestone dark:text-dark-on-surface">
                Ready to see where you fit?
              </h2>
              <p className="font-body text-body-md text-light-on-milestone dark:text-dark-on-surface-muted">
                100% free to use, zero coding experience required, and your results stay yours.
              </p>
            </div>

            <button
              type="button"
              onClick={handleDiscoverClick}
              className="group dta-press shrink-0 inline-flex items-center justify-center gap-gutter-sm px-gutter-xl py-4 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border-2 border-light-outline dark:border-dark-outline dta-shadow-md"
            >
              <span className="font-label text-label-lg">Discover My Path</span>
              <span
                className="material-symbols-outlined text-[20px] transition-transform duration-150 group-hover:translate-x-1"
                aria-hidden="true"
              >
                arrow_forward
              </span>
            </button>
          </div>
        </section>
      </main>

      {/* Minimal Footer */}
      <footer className="border-t-2 border-light-outline dark:border-dark-outline bg-light-surface dark:bg-dark-surface py-gutter-lg">
        <div className="max-w-6xl mx-auto px-gutter-md md:px-page-margin flex flex-col sm:flex-row items-center justify-between gap-gutter-sm">
          <span className="font-mono text-mono-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
            Career Compass • DevTrack Academy
          </span>
          <span className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
            Build real skills, build real projects.
          </span>
        </div>
      </footer>
    </div>
  );
};
