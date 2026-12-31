/**
 * The opening of a page, on a map of contour lines across the full width: a small line, a poster headline and one paragraph.
 * Text here has the full text colour, because the lines run behind it.
 */
export const Masthead = ({ kicker, title, wide = false, children }) => (
  <section className="dta-map shrink-0 border-b border-light-outline dark:border-dark-outline bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface">
    <div className={`${wide ? 'max-w-6xl' : 'max-w-5xl'} mx-auto px-gutter-md md:px-page-margin py-gutter-lg md:py-gutter-xl grid grid-cols-1 md:grid-cols-12 items-end gap-gutter-md md:gap-gutter-xl`}>
      <div className="min-w-0 md:col-span-8 flex flex-col gap-gutter-md">
        {kicker && <div className="flex flex-wrap items-center gap-2 font-mono text-mono-sm uppercase">{kicker}</div>}
        <h1 className="dta-headline text-[clamp(2.5rem,6.6vw,5rem)]">{title}</h1>
      </div>
      <div className="min-w-0 md:col-span-4 flex flex-col items-start gap-gutter-md font-body text-body-md text-pretty">
        {children}
      </div>
    </div>
  </section>
);
