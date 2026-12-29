/**
 * DevTrack V2 web app — screen flow as a pure reducer, so every transition can be tested without a browser.
 * The server owns the session; this only decides which screen shows it.
 */
import type { AvailabilityView, ResultView, SessionView } from '../server/contracts.ts';
import type { ClientErrorCode } from './api.ts';

export type Screen =
  | { readonly name: 'loading' }
  | { readonly name: 'unreachable'; readonly message: string }
  /** DevTrack answered at the start, but not in a way that can be used. */
  | { readonly name: 'problem'; readonly message: string }
  | { readonly name: 'blocked'; readonly message: string }
  | { readonly name: 'welcome' }
  | { readonly name: 'before'; readonly step: number }
  | { readonly name: 'welcome_back'; readonly session: SessionView }
  | { readonly name: 'stage'; readonly session: SessionView }
  | { readonly name: 'question'; readonly session: SessionView }
  | { readonly name: 'done'; readonly session: SessionView }
  | { readonly name: 'result'; readonly result: ResultView }
  | { readonly name: 'ended'; readonly reason: 'deleted' | 'expired' | 'changed' };

export interface FlowState {
  readonly screen: Screen;
  readonly availability: AvailabilityView | null;
  /** A request is on its way: buttons wait, so an answer is not sent twice. */
  readonly busy: boolean;
  /** Shown above the current screen; the person's place and choice are kept. */
  readonly notice: string | null;
  /** The notice is about a failed request that can be repeated ("Try again"). */
  readonly canRetry: boolean;
}

export type FlowAction =
  /** `again`: a failed request is repeated. Its message stays, so the focus on "Try again" is not lost. */
  | { readonly type: 'busy'; readonly again?: boolean }
  | { readonly type: 'available'; readonly availability: AvailabilityView }
  /** Remembers the answer without changing the screen (a stored session is still being fetched). */
  | { readonly type: 'known'; readonly availability: AvailabilityView }
  | { readonly type: 'before'; readonly step: number }
  | { readonly type: 'welcome' }
  | { readonly type: 'restored'; readonly session: SessionView }
  /** `notice`: something the person must know about how the session got here. */
  | { readonly type: 'session'; readonly session: SessionView; readonly notice?: string }
  | { readonly type: 'stage_read' }
  /** The person changed their choice: the failed request no longer says what they want, so it is not offered again. */
  | { readonly type: 'choice_changed' }
  | { readonly type: 'result'; readonly result: ResultView }
  | { readonly type: 'deleted' }
  | { readonly type: 'failed'; readonly code: ClientErrorCode; readonly message: string };

export const INITIAL: FlowState = { screen: { name: 'loading' }, availability: null, busy: true, notice: null, canRetry: false };

/** Error codes after which the session cannot be used any more. */
export const isSessionLost = (code: ClientErrorCode): boolean => code === 'SESSION_NOT_FOUND' || code === 'SESSION_EXPIRED' || code === 'VERSION_CHANGED';

const stageOf = (s: Screen): number | undefined => (s.name === 'question' || s.name === 'stage' ? s.session.question?.stage : undefined);

function screenFor(session: SessionView, from: Screen): Screen {
  if (session.state !== 'in_progress' || session.question === null) return { name: 'done', session };
  // A new part of the questions is introduced once, before its first question.
  return stageOf(from) === session.question.stage ? { name: 'question', session } : { name: 'stage', session };
}

export function flow(state: FlowState, action: FlowAction): FlowState {
  const show = (screen: Screen): FlowState => ({ ...state, screen, busy: false, notice: null, canRetry: false });
  switch (action.type) {
    case 'busy':
      return action.again === true && state.canRetry ? { ...state, busy: true } : { ...state, busy: true, notice: null, canRetry: false };
    case 'available':
      return { ...show(action.availability.available ? { name: 'welcome' } : { name: 'blocked', message: action.availability.message }), availability: action.availability };
    case 'known':
      return { ...state, availability: action.availability };
    case 'welcome':
      return show({ name: 'welcome' });
    case 'before':
      return show(action.step < 0 ? { name: 'welcome' } : { name: 'before', step: action.step });
    case 'restored':
      return show(action.session.state === 'in_progress' ? { name: 'welcome_back', session: action.session } : { name: 'done', session: action.session });
    case 'session':
      return { ...show(screenFor(action.session, state.screen)), notice: action.notice ?? null };
    case 'stage_read':
      return state.screen.name === 'stage' ? show({ name: 'question', session: state.screen.session }) : state;
    case 'choice_changed':
      return state.canRetry && !state.busy ? { ...state, notice: null, canRetry: false } : state;
    case 'result':
      return show({ name: 'result', result: action.result });
    case 'deleted':
      return show({ name: 'ended', reason: 'deleted' });
    case 'failed':
      if (isSessionLost(action.code)) return show({ name: 'ended', reason: action.code === 'VERSION_CHANGED' ? 'changed' : 'expired' });
      if (action.code === 'RELEASE_BLOCKED') return show({ name: 'blocked', message: action.message });
      if (state.screen.name === 'loading' || state.screen.name === 'unreachable' || state.screen.name === 'problem') return show({ name: action.code === 'OFFLINE' ? 'unreachable' : 'problem', message: action.message });
      return { ...state, busy: false, notice: action.message, canRetry: true };
  }
}
