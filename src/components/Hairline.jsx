/** The drawings of the site: 1px lines without fills. They take the text colour, and one orange segment runs along them. */

/** A line that is drawn once. With `trace` a segment then keeps running along it. */
export const Stroke = ({ d, trace = false, delay = 0 }) => (
  <>
    <path d={d} pathLength="100" className="dta-draw" style={{ animationDelay: `${delay}ms` }} stroke="currentColor" shapeRendering="crispEdges" />
    {trace && <path d={d} pathLength="100" className="dta-trace" shapeRendering="crispEdges" />}
  </>
);

/** The compass of the logo's name, as an emblem beside a heading. */
export const Compass = ({ className = 'w-16 h-16' }) => (
  <svg className={`shrink-0 text-light-on-surface dark:text-dark-on-surface ${className}`} viewBox="0 0 64 64" fill="none" aria-hidden="true">
    <circle cx="32" cy="32" r="31" pathLength="100" className="dta-draw" stroke="currentColor" />
    <circle cx="32" cy="32" r="31" pathLength="100" className="dta-trace" />
    <path d="M32 1V9M32 55V63M1 32H9M55 32H63" stroke="currentColor" />
    <path d="M42 22L35 35L22 42L29 29Z" pathLength="100" className="dta-draw" stroke="currentColor" />
    <path d="M29 29L35 35" stroke="currentColor" />
  </svg>
);

/** `value` is a percentage. Without a `label` the bar is decoration beside a text that says the same. */
export const Progress = ({ value, label, className = '' }) => (
  <div
    className={`dta-progress text-light-on-surface dark:text-dark-on-surface ${className}`}
    {...(label ? { role: 'progressbar', 'aria-label': label, 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': value } : { 'aria-hidden': true })}
  >
    <span style={{ transform: `scaleX(${value / 100})` }} />
  </div>
);

/** Stands where a button's icon was while the server works. */
export const Working = () => <span className="dta-working" aria-hidden="true" />;

/** The right half of the login and registration pages: numbered steps along one line. */
export const TrailPanel = ({ label, meta, steps, children }) => (
  <aside className="dta-map lg:col-span-6 border-t lg:border-t-0 lg:border-l border-light-outline dark:border-dark-outline bg-light-surface-container dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface px-gutter-md py-gutter-lg md:px-gutter-lg lg:p-gutter-xl flex flex-col justify-between gap-gutter-lg lg:overflow-y-auto">
    <div className="flex items-center justify-between gap-gutter-sm font-mono text-mono-sm uppercase">
      <span>{label}</span>
      <span>{meta}</span>
    </div>
    <div className="flex gap-gutter-lg">
      <span className="dta-line-y" aria-hidden="true" />
      <ol className="flex-1 min-w-0 flex flex-col">
        {steps.map((step, i) => (
          <li key={step} className="flex items-baseline gap-gutter-md py-gutter-md lg:py-[clamp(12px,2.4dvh,24px)] not-last:border-b border-light-outline dark:border-dark-outline">
            <span className="font-mono text-mono-sm">{String(i + 1).padStart(2, '0')}</span>
            <span className="dta-headline min-w-0 text-[clamp(2.75rem,7.5vw,7rem)]">{step}</span>
          </li>
        ))}
      </ol>
    </div>
    <p className="max-w-md font-body text-body-sm">{children}</p>
  </aside>
);
