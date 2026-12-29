import { BrandMark } from './BrandMark';
import { ThemeToggle } from './ThemeToggle';

/** A short message in the site's style: not found, errors and unfinished areas. */
export function MessagePage({ title, text, children }) {
  return (
    <div className="dta-page-transition min-h-(--dta-screen,100vh) flex flex-col">
      <header className="w-full border-b-2 border-light-outline dark:border-dark-outline">
        <div className="max-w-5xl mx-auto px-gutter-md md:px-page-margin py-2.5 flex items-center justify-between gap-gutter-md">
          <BrandMark size="sm" />
          <ThemeToggle />
        </div>
      </header>
      <main className="flex-1 max-w-5xl w-full mx-auto px-gutter-md md:px-page-margin py-section flex flex-col items-start justify-center gap-gutter-md">
        <h1 className="font-display text-display-md-mobile md:text-display-md text-light-on-surface dark:text-dark-on-surface">
          {title}
        </h1>
        <p className="font-body text-body-lg text-light-on-surface-muted dark:text-dark-on-surface-muted max-w-prose">
          {text}
        </p>
        {children}
      </main>
    </div>
  );
}

export const messageButtonClass =
  'dta-press inline-flex items-center justify-center px-gutter-lg py-3 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border-2 border-light-outline dark:border-dark-outline dta-shadow-md font-label text-label-lg';
