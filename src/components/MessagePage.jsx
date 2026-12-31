import { BrandMark } from './BrandMark';
import { ThemeToggle } from './ThemeToggle';

/** A short message in the site's style: not found, errors and unfinished areas. */
export function MessagePage({ title, text, children }) {
  return (
    <div className="dta-page-transition min-h-(--dta-screen,100vh) flex flex-col">
      <header className="w-full border-b border-light-outline dark:border-dark-outline">
        <div className="max-w-5xl mx-auto px-gutter-md md:px-page-margin py-2.5 flex items-center justify-between gap-gutter-md">
          <BrandMark size="sm" />
          <ThemeToggle />
        </div>
      </header>
      <main className="dta-map flex-1 flex flex-col justify-end border-light-outline dark:border-dark-outline bg-light-surface-container dark:bg-dark-surface-container">
        <div className="max-w-5xl w-full mx-auto px-gutter-md md:px-page-margin py-section md:py-stage-pad flex flex-col items-start gap-gutter-lg">
          <h1 className="dta-headline text-[clamp(3rem,10vw,8rem)] text-light-on-surface dark:text-dark-on-surface">
            {title}
          </h1>
          <p className="font-body text-body-lg text-light-on-surface dark:text-dark-on-surface max-w-prose">
            {text}
          </p>
          {children}
        </div>
      </main>
    </div>
  );
}

export const messageButtonClass =
  'dta-press inline-flex items-center justify-center px-gutter-lg py-3 bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border border-light-outline dark:border-dark-outline font-label text-label-lg';
