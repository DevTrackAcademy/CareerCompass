/** DevTrack V2 web app — connects the flow, the API and the screens (mega mission 26). Imports nothing from V1. */
import { AnimatePresence, domAnimation, LazyMotion, m, MotionConfig, useReducedMotion } from 'motion/react';
import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import type { AnswerRequest } from '../server/contracts.ts';
import { ApiFailure, createApi, PLAIN_FAILURE, type Api } from './api.ts';
import { flow, INITIAL, isSessionLost, type FlowAction, type Screen } from './flow.ts';
import { ALREADY_SAVED } from './copy.ts';
import { ResultScreen } from './resultScreen.tsx';
import { BeforeScreen, BlockedScreen, DoneScreen, EndedScreen, LoadingScreen, QuestionScreen, StageScreen, UnreachableScreen, WelcomeBackScreen, WelcomeScreen } from './screens.tsx';
import { Button, Notice } from './ui.tsx';

/** This tab only: closing the tab forgets the key, so the next person on a shared computer cannot open the session. */
export const TOKEN_KEY = 'devtrack-v2-session';

const store = {
  read: (): string | null => {
    try {
      return sessionStorage.getItem(TOKEN_KEY);
    } catch {
      return null;
    }
  },
  write: (token: string | null): void => {
    try {
      if (token === null) sessionStorage.removeItem(TOKEN_KEY);
      else sessionStorage.setItem(TOKEN_KEY, token);
    } catch {
      // Storage is blocked: the session still works until the page is reloaded.
    }
  },
};

const TITLES: Readonly<Record<Screen['name'], string>> = Object.freeze({
  loading: 'Loading', unreachable: 'Not reachable', problem: 'Not working', blocked: 'Not open yet', welcome: 'Welcome', before: 'Before you start', welcome_back: 'Welcome back', stage: 'Next part', question: 'Question', done: 'Finished', result: 'Your summary', ended: 'Session ended',
});

/** A new key remounts (and animates) the screen. */
const keyOf = (s: Screen): string => (s.name === 'question' ? `q${s.session.question!.position}` : s.name === 'stage' ? `s${s.session.question!.stage}` : s.name === 'before' ? `b${s.step}` : s.name);

type Theme = 'auto' | 'light' | 'dark';
const NEXT_THEME: Readonly<Record<Theme, Theme>> = Object.freeze({ auto: 'light', light: 'dark', dark: 'auto' });

export function App({ api: given }: { readonly api?: Api }) {
  const [api] = useState(() => given ?? createApi());
  const [state, dispatch] = useReducer(flow, INITIAL);
  const [theme, setTheme] = useState<Theme>('auto');
  const token = useRef<string | null>(store.read());
  const retry = useRef<(() => void) | null>(null);
  const leave = useRef<HTMLDialogElement>(null);
  /** Number of the newest request. An older one that finishes later is ignored, so it cannot undo what came after it. */
  const newest = useRef(0);
  const { screen, busy, notice, canRetry, availability } = state;
  // MotionConfig alone still draws the first frame at the offset, so the offset itself is removed.
  const still = useReducedMotion() === true;

  const keep = (value: string | null): void => {
    token.current = value;
    store.write(value);
  };

  /** Runs one request; on failure the same request can be repeated with "Try again". */
  const run = useCallback((work: () => Promise<FlowAction>, again = false): void => {
    newest.current += 1;
    const mine = newest.current;
    dispatch({ type: 'busy', again });
    work().then((action) => {
      if (mine === newest.current) dispatch(action);
    }, (error: unknown) => {
      if (mine !== newest.current) return;
      const failure = error instanceof ApiFailure ? error : new ApiFailure('INTERNAL', PLAIN_FAILURE);
      // After a change of version the answers still exist: the key is kept, so that they can be deleted.
      if (isSessionLost(failure.code) && failure.code !== 'VERSION_CHANGED') keep(null);
      retry.current = () => run(work, true);
      dispatch({ type: 'failed', code: failure.code, message: failure.message });
    });
  }, []);

  const load = useCallback((): void => {
    run(async () => {
      const open = await api.availability();
      if (!open.available || token.current === null) return { type: 'available', availability: open };
      dispatch({ type: 'known', availability: open });
      return { type: 'restored', session: await api.session(token.current) };
    });
  }, [api, run]);
  useEffect(load, [load]);
  useEffect(() => {
    document.title = `${TITLES[screen.name]} · DevTrack`;
  }, [screen.name]);
  useEffect(() => {
    if (theme === 'auto') delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = theme;
  }, [theme]);

  const start = (): void =>
    run(async () => {
      const created = await api.start(availability?.consent?.version);
      keep(created.token);
      return { type: 'session', session: created.session };
    });
  const answer = (a: AnswerRequest): void =>
    run(async () => {
      try {
        return { type: 'session', session: (await api.answer(token.current!, a)).session };
      } catch (error) {
        // Another tab moved on: show the session as it now is, instead of an error the person cannot act on.
        if (error instanceof ApiFailure && ['ANSWER_CONFLICT', 'OUT_OF_ORDER', 'SESSION_FINISHED'].includes(error.code)) {
          const session = await api.session(token.current!);
          return error.code === 'ANSWER_CONFLICT' ? { type: 'session', session, notice: ALREADY_SAVED } : { type: 'session', session };
        }
        throw error;
      }
    });
  const finish = (): void => run(async () => ({ type: 'session', session: await api.finish(token.current!) }));
  const showResult = (): void =>
    run(async () => {
      try {
        return { type: 'result', result: await api.result(token.current!) };
      } catch (error) {
        // The session is not finished after all: go back to where it really is.
        if (error instanceof ApiFailure && error.code === 'RESULT_NOT_READY') return { type: 'session', session: await api.session(token.current!) };
        throw error;
      }
    });
  const remove = (): void =>
    run(async () => {
      try {
        if (token.current !== null) await api.remove(token.current);
      } catch (error) {
        // Already gone counts as deleted; any other failure must not claim success.
        if (!(error instanceof ApiFailure && (error.code === 'SESSION_NOT_FOUND' || error.code === 'SESSION_EXPIRED'))) throw error;
      }
      keep(null);
      return { type: 'deleted' };
    });

  const startOver = (): void => {
    keep(null);
    load();
  };
  /** Offered wherever a session may still be stored. */
  const ifStored = token.current === null ? {} : { onDelete: remove };

  const inSession = screen.name === 'question' || screen.name === 'stage';
  const view = (): React.JSX.Element => {
    switch (screen.name) {
      case 'loading': return <LoadingScreen />;
      case 'unreachable': return <UnreachableScreen message={screen.message} busy={busy} onRetry={load} {...ifStored} />;
      case 'problem': return <UnreachableScreen reached message={screen.message} busy={busy} onRetry={load} {...ifStored} />;
      case 'blocked': return <BlockedScreen message={screen.message} busy={busy} {...ifStored} />;
      case 'welcome': return <WelcomeScreen onNext={() => dispatch({ type: 'before', step: 0 })} />;
      case 'before': return <BeforeScreen step={screen.step} consent={availability?.consent ?? null} busy={busy} onStep={(step) => dispatch({ type: 'before', step })} onStart={start} />;
      case 'welcome_back': return <WelcomeBackScreen session={screen.session} onContinue={() => dispatch({ type: 'session', session: screen.session })} onDelete={remove} />;
      case 'stage': return <StageScreen session={screen.session} onContinue={() => dispatch({ type: 'stage_read' })} />;
      case 'question': return <QuestionScreen session={screen.session} busy={busy} onAnswer={answer} onChoice={() => dispatch({ type: 'choice_changed' })} />;
      case 'done': return <DoneScreen session={screen.session} busy={busy} onResult={showResult} onDelete={remove} />;
      case 'result': return <ResultScreen result={screen.result} busy={busy} onDelete={remove} />;
      case 'ended': return <EndedScreen reason={screen.reason} busy={busy} onAgain={startOver} onDelete={remove} />;
    }
  };

  return (
    <MotionConfig reducedMotion="user" transition={{ duration: 0.22, ease: [0.2, 0.7, 0.2, 1] }}>
      <LazyMotion features={domAnimation} strict>
        <div className="dt-app">
          <header className="dt-header dt-no-print">
            <p className="dt-brand">
              <svg viewBox="0 0 32 32" width="28" height="28" aria-hidden="true">
                <path d="M6 23c6 0 5-14 11-14h7" />
                <circle cx="25" cy="9" r="3.5" />
              </svg>
              DevTrack
            </p>
            <div className="dt-header-actions">
              <Button kind="plain" onClick={() => setTheme(NEXT_THEME[theme])}>
                Theme: {theme === 'auto' ? 'Auto' : theme === 'light' ? 'Light' : 'Dark'}
              </Button>
              {inSession ? (
                <Button kind="plain" onClick={() => leave.current?.showModal()}>
                  Stop
                </Button>
              ) : null}
            </div>
          </header>
          {availability?.mode === 'demonstration' ? <p className="dt-banner">Development demonstration. Not for use with real students.</p> : null}
          <main>
            {notice === null ? null : (
              <Notice busy={busy} {...(canRetry ? { onRetry: () => retry.current?.() } : {})}>{notice}</Notice>
            )}
            <AnimatePresence mode="wait" initial={false}>
              <m.div key={keyOf(screen)} initial={{ opacity: 0, y: still ? 0 : 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: still ? 0 : -8, transition: { duration: 0.12 } }}>
                {view()}
              </m.div>
            </AnimatePresence>
          </main>
          <dialog ref={leave} className="dt-dialog" aria-labelledby="leave-title">
            <h2 id="leave-title">Stop here?</h2>
            <p>You can see a summary of the answers you have given, or delete them.</p>
            <form method="dialog" className="dt-actions">
              <button className="dt-button dt-button-main" autoFocus>
                Keep going
              </button>
              <button className="dt-button dt-button-plain" onClick={finish}>
                Stop and see my summary
              </button>
              <button className="dt-button dt-button-danger" onClick={remove}>
                Delete my answers
              </button>
            </form>
          </dialog>
        </div>
      </LazyMotion>
    </MotionConfig>
  );
}
