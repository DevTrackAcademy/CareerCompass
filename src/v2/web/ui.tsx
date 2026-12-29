/** DevTrack V2 web app — small shared building blocks. */
import { useEffect, useRef, type ReactNode } from 'react';

/** The page heading takes focus when a screen appears, so keyboard and screen-reader users start at the top. */
export function ScreenHeading({ children, quiet = false }: { readonly children: ReactNode; readonly quiet?: boolean }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, []);
  return (
    <h1 ref={ref} tabIndex={-1} className={quiet ? 'dt-h1 dt-h1-quiet' : 'dt-h1'}>
      {children}
    </h1>
  );
}

export function Button({ kind = 'main', children, busy = false, ...rest }: { readonly kind?: 'main' | 'plain' | 'danger'; readonly children: ReactNode; readonly busy?: boolean; readonly onClick?: () => void; readonly type?: 'button' | 'submit'; readonly form?: string }) {
  // aria-disabled instead of disabled: the button keeps keyboard focus while a request is on its way.
  return (
    <button type="button" {...rest} className={`dt-button dt-button-${kind}`} aria-disabled={busy || undefined} onClick={(e) => (busy ? e.preventDefault() : rest.onClick?.())}>
      {children}
    </button>
  );
}

export function Notice({ children, onRetry, busy = false }: { readonly children: ReactNode; readonly onRetry?: () => void; readonly busy?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  // On a small screen the message can be above what is visible, and pressing the button would seem to do nothing.
  useEffect(() => {
    if (!busy) box.current?.scrollIntoView({ block: 'nearest' });
  }, [children, busy]);
  return (
    <div ref={box} className="dt-notice" role="alert">
      <p>{busy ? 'Trying again…' : children}</p>
      {onRetry === undefined ? null : <Button kind="plain" busy={busy} onClick={onRetry}>Try again</Button>}
    </div>
  );
}

/** Five parts, plus a closing segment. The words carry the meaning; the drawing repeats it. */
export function Trail({ stage, answered }: { readonly stage: number; readonly answered: number }) {
  const label = stage > 5 ? 'Last few questions' : `Part ${stage} of 5`;
  return (
    <div className="dt-trail">
      <p className="dt-trail-text">
        <span>{label}</span>
        <span>
          {answered} {answered === 1 ? 'question' : 'questions'} done
        </span>
      </p>
      <ol aria-hidden="true">
        {[1, 2, 3, 4, 5, 6].map((n) => (
          <li key={n} className={n < stage ? 'dt-done' : n === stage ? 'dt-now' : undefined} />
        ))}
      </ol>
    </div>
  );
}
