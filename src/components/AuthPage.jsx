import { BrandMark } from './BrandMark';
import { ThemeToggle } from './ThemeToggle';

/** One card in the middle of the screen, for the shorter forms around an account. */
export function AuthPage({ title, text, wide = false, action, children }) {
  return (
    <div className="dta-page-transition min-h-screen flex flex-col">
      <header className="w-full border-b border-light-outline dark:border-dark-outline">
        <div className="max-w-5xl mx-auto px-gutter-md md:px-page-margin py-2.5 flex items-center justify-between gap-gutter-md">
          <BrandMark to="/" size="sm" hideSubtitleOnMobile />
          <div className="flex items-center gap-gutter-sm">
            <ThemeToggle />
            {action}
          </div>
        </div>
      </header>
      <main className="dta-map bg-light-surface-container dark:bg-dark-surface-container-low flex-1 flex flex-col items-center justify-center px-gutter-md py-6">
        <section className={`w-full ${wide ? 'max-w-3xl' : 'max-w-md'} bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline p-5 md:p-6 flex flex-col gap-4`}>
          <div className="flex flex-col gap-1">
            <h1 className="dta-headline text-[34px] sm:text-[42px] text-light-on-surface dark:text-dark-on-surface">{title}</h1>
            {text && <p className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">{text}</p>}
          </div>
          {children}
        </section>
      </main>
    </div>
  );
}
