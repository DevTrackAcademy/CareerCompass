'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { BrandMark } from '@/src/components/BrandMark';
import { Stroke } from '@/src/components/Hairline';
import { ThemeToggle } from '@/src/components/ThemeToggle';

const TRACKS = [
  {
    key: 'frontend',
    label: 'Frontend & UI',
    copy: 'Love visual craft and instant feedback? Build interactive interfaces people actually enjoy using.',
  },
  {
    key: 'backend',
    label: 'Backend & APIs',
    copy: 'Enjoy logic, data flow, and speed? Power the servers and databases behind modern apps.',
  },
  {
    key: 'systems',
    label: 'System Design',
    copy: 'Curious how apps scale to millions? Architect reliable, high-throughput systems.',
  },
  {
    key: 'aiml',
    label: 'AI & ML',
    copy: 'Fascinated by intelligent tools? Train, evaluate, and ship practical AI features.',
  },
];

const STEPS = [
  {
    title: 'Discover Yourself',
    copy: 'Answer quick, plain-English prompts about how you solve puzzles, what excites you, and how you like to learn.',
  },
  {
    title: 'Find Your Domain',
    copy: 'Explore descriptive direction groups across 16 technology career paths—including Frontend, Backend, System Design, and AI & ML—with clear context.',
  },
  {
    title: 'Start Your Journey',
    copy: 'Jump straight into hands-on DevTrack Academy workshops, in-browser coding labs, and guided portfolio projects.',
  },
];

const line = 'border-light-outline dark:border-dark-outline';
const muted = 'text-light-on-surface-muted dark:text-dark-on-surface-muted';
const column = 'max-w-6xl mx-auto px-gutter-md md:px-page-margin';

/** The rows of the path map are this high, so that the lines meet the middle of each button. */
const ROW = 64;
const MAP_HEIGHT = ROW * TRACKS.length;

const DiscoverButton = ({ onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className={`dta-press shrink-0 inline-flex items-center justify-between gap-gutter-xl px-gutter-lg py-5 bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border ${line}`}
  >
    <span className="font-label text-label-lg">Discover My Path</span>
    <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
      arrow_forward
    </span>
  </button>
);

export const LandingPage = () => {
  const router = useRouter();
  const [activeTrack, setActiveTrack] = useState(TRACKS[0].key);
  const active = TRACKS.findIndex(({ key }) => key === activeTrack);
  const pathTo = (row) => `M0 ${MAP_HEIGHT / 2}H40V${row * ROW + ROW / 2}H80`;

  // The registration page sends signed-in visitors on to their dashboard.
  const handleDiscoverClick = () => router.push('/signup');

  return (
    <div id="top" className="dta-page-transition min-h-screen flex flex-col">
      <header className={`w-full border-b ${line}`}>
        <div className={`${column} py-gutter-md flex items-center justify-between gap-gutter-sm sm:gap-gutter-md`}>
          <BrandMark to="/" hideSubtitleOnMobile symbolWhenNarrow />

          <nav className="flex items-center shrink-0 min-w-0" aria-label="Primary navigation">
            <ThemeToggle className="w-10 h-10" />
            <button
              type="button"
              onClick={() => router.push('/login')}
              className={`dta-press shrink-0 -ml-px h-10 inline-flex items-center justify-center px-2.5 sm:px-gutter-md border ${line}`}
            >
              <span className="font-label text-label-lg">Login</span>
            </button>
            <button
              type="button"
              onClick={() => router.push('/signup')}
              className={`dta-press shrink-0 -ml-px h-10 inline-flex items-center justify-center px-3 sm:px-gutter-lg bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border ${line}`}
            >
              <span className="font-label text-label-lg">Get Started</span>
            </button>
          </nav>
        </div>
      </header>

      <main className="flex-1">
        {/* The headline takes the full width. What it means, and the path map, stand below it. */}
        <section>
          <div className="dta-map bg-light-surface-container dark:bg-dark-surface-container">
            <div className={`${column} pt-gutter-lg pb-section md:pb-stage-pad`}>
              <p className={`pb-gutter-md border-b ${line} flex flex-col sm:flex-row justify-between gap-gutter-xs font-mono text-mono-sm uppercase`}>
                <span>Free to use • No coding experience required</span>
                <span className="max-sm:hidden">16 career directions</span>
              </p>
              {/* The button stands in the free corner beside the last line, or below it on a small screen. */}
              <div className="relative mt-section">
                <h1 className="dta-headline text-[clamp(2.5rem,12.4vw,8.5rem)]">
                  <span className="block">Not sure </span>
                  <span className="block">where to start? </span>
                  <span className="block md:pl-[1.4em]">Let&apos;s find </span>
                  <span className="block md:pl-[1.4em]">
                    <span className="inline-block px-[0.12em] -ml-[0.12em] pb-[0.04em] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary">
                      your path.
                    </span>
                  </span>
                </h1>
                <div className="mt-gutter-xl lg:mt-0 lg:absolute lg:right-0 lg:bottom-0 flex">
                  <DiscoverButton onClick={handleDiscoverClick} />
                </div>
              </div>
            </div>
          </div>

          <div className={`border-t ${line}`}>
            <div className={`${column} grid grid-cols-1 lg:grid-cols-12`}>
              <div className="lg:col-span-5 py-gutter-xl lg:py-section lg:pr-section">
                <p className="font-title font-medium text-[20px] md:text-[24px] leading-[1.4] max-w-prose text-pretty">
                  Career Compass is a free career discovery journey by DevTrack Academy that helps you explore 16
                  technology career directions. Instead of a stressful exam, answer thoughtful, plain-English prompts to
                  see which paths fit how you naturally think and work.
                </p>
              </div>

              <div className={`lg:col-span-7 py-gutter-xl lg:py-section lg:pl-section border-t lg:border-t-0 lg:border-l ${line}`}>
                <div className="flex items-stretch">
                  <span className={`self-center shrink-0 inline-flex items-center justify-center w-16 h-16 border ${line} font-display font-bold text-title-md`}>
                    YOU
                  </span>
                  <svg className="shrink-0 w-10 sm:w-20" height={MAP_HEIGHT} viewBox={`0 0 80 ${MAP_HEIGHT}`} preserveAspectRatio="none" fill="none" aria-hidden="true">
                    <g className="opacity-30">
                      {TRACKS.map(({ key }, row) => (
                        <path key={key} d={pathTo(row)} stroke="currentColor" shapeRendering="crispEdges" />
                      ))}
                    </g>
                    <Stroke key={activeTrack} d={pathTo(active)} trace />
                  </svg>
                  <div className={`flex-1 min-w-0 border ${line}`} role="group" aria-label="Explore career tracks">
                    {TRACKS.map(({ key, label }) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setActiveTrack(key)}
                        aria-pressed={activeTrack === key}
                        style={{ height: ROW - 0.5 }}
                        className={`dta-press w-full flex items-center px-gutter-md text-left font-title text-title-md not-last:border-b ${line} ${
                          activeTrack === key ? 'bg-light-secondary dark:bg-dark-secondary text-light-on-secondary dark:text-dark-on-secondary' : ''
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
                <p className="mt-gutter-md min-h-[60px] font-body text-body-sm text-pretty" aria-live="polite">
                  {TRACKS[active].copy}
                </p>
                <p className={`mt-gutter-sm font-mono text-mono-sm ${muted}`}>
                  4 representative examples from 16 technology career directions
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* A table of contents: the heading stays on the left while the rows go by */}
        <section>
          <span className="dta-line" aria-hidden="true" />
          <div className={`${column} py-section md:py-stage-pad grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl lg:gap-0`}>
            <div className="lg:col-span-4 lg:pr-gutter-xl">
              <div className="lg:sticky lg:top-gutter-xl flex flex-col gap-gutter-md">
                <h2 className="dta-headline text-[clamp(2.5rem,5.4vw,4.5rem)]">Three simple stages</h2>
                <p className={`font-body text-body-md ${muted}`}>
                  From curiosity to your first real project—no prior syntax required.
                </p>
              </div>
            </div>
            <ol className={`lg:col-span-8 border-t ${line}`}>
              {STEPS.map(({ title, copy }, i) => (
                <li key={title} className={`py-gutter-lg md:py-gutter-xl grid grid-cols-[4rem_1fr] md:grid-cols-[9rem_1fr] items-start border-b ${line}`}>
                  <span className="dta-headline text-[4rem] md:text-[8rem] leading-[0.9]" aria-hidden="true">
                    {i + 1}
                  </span>
                  <div className="flex flex-col gap-gutter-sm md:pt-gutter-sm">
                    <h3 className="font-headline text-headline-md">{title}</h3>
                    <p className={`max-w-prose font-body text-body-md text-pretty ${muted}`}>{copy}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="dta-map bg-light-secondary dark:bg-dark-secondary text-light-on-secondary dark:text-dark-on-secondary">
          <div className={`${column} py-stage-pad md:py-24 grid grid-cols-1 md:grid-cols-12 items-end gap-gutter-xl`}>
            <h2 className="md:col-span-8 dta-headline text-[clamp(3rem,9vw,7rem)]">Ready to see where you fit?</h2>
            <div className="md:col-span-4 flex flex-col gap-gutter-lg">
              <p className="font-body text-body-md">
                100% free to use, zero coding experience required, and your results stay yours.
              </p>
              <DiscoverButton onClick={handleDiscoverClick} />
            </div>
          </div>
        </section>
      </main>

      <footer className={`border-t ${line} py-gutter-lg`}>
        <div className={`${column} flex flex-col sm:flex-row justify-between gap-gutter-sm font-mono text-mono-sm ${muted}`}>
          <span>Career Compass • DevTrack Academy</span>
          <span>Build real skills, build real projects.</span>
        </div>
      </footer>
    </div>
  );
};
