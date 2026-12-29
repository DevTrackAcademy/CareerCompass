/**
 * DevTrack V2 — API contracts shared by the server and the web app (mega mission 27).
 *
 * Types and constants only: no server code, so the browser bundle can import this file. Nothing here names
 * a target, a scoring key, a career mapping or a hash: the browser never receives how an answer is used.
 */
export const API_PREFIX = '/api/v2';

/** 'demonstration' admits DRAFT questions and is never for real students. Derived from the policy, never sent by a client. */
export type ServiceMode = 'student' | 'demonstration';

export type ApiErrorCode =
  | 'RELEASE_BLOCKED'
  | 'INVALID_REQUEST'
  | 'TOO_LARGE'
  | 'UNSUPPORTED_MEDIA_TYPE'
  | 'FORBIDDEN_ORIGIN'
  | 'SESSION_NOT_FOUND'
  | 'SESSION_EXPIRED'
  | 'SESSION_FINISHED'
  | 'RESULT_NOT_READY'
  | 'OUT_OF_ORDER'
  | 'ANSWER_CONFLICT'
  | 'VERSION_CHANGED'
  | 'RATE_LIMITED'
  | 'BUSY'
  | 'NOT_FOUND'
  | 'METHOD_NOT_ALLOWED'
  | 'INTERNAL';

export interface ApiError {
  readonly error: { readonly code: ApiErrorCode; readonly message: string; readonly requestId?: string };
}

export interface AvailabilityView {
  readonly available: boolean;
  readonly mode: ServiceMode;
  /** Plain-language message for the person using the app. Internal gate reasons are never sent. */
  readonly message: string;
  readonly maxQuestions: number;
  /** The approved consent text, shown word for word before a student session. Null in a demonstration, and while none is approved. */
  readonly consent: { readonly version: string; readonly statements: readonly string[] } | null;
}

export interface QuestionView {
  /** Zero-based position in this session. The client sends it back, so a repeated or late answer is recognised. */
  readonly position: number;
  readonly itemId: string;
  readonly text: string;
  readonly kind: 'rating' | 'experience';
  readonly options: readonly { readonly value: string; readonly label: string }[];
  readonly allowNotTriedYet: boolean;
  /** 1-5, or 6 for the closing questions that are for the report only. */
  readonly stage: number;
  readonly stageTitle: string;
  readonly stageIntro: string;
  /** Why this question is asked, in plain words. */
  readonly why: string;
  readonly draft: boolean;
}

export type SessionState = 'in_progress' | 'completed' | 'stopped_early';

export interface SessionView {
  readonly state: SessionState;
  readonly mode: ServiceMode;
  readonly answered: number;
  readonly maxQuestions: number;
  readonly question: QuestionView | null;
  /** ISO time after which the session is removed if it is not used. */
  readonly expiresAt: string;
}

export interface CreatedSession {
  /** Random access key for this session. Shown once; only its hash is stored. */
  readonly token: string;
  readonly session: SessionView;
}

export type AnswerRequest = {
  readonly position: number;
  readonly itemId: string;
} & ({ readonly status: 'answered'; readonly value: string } | { readonly status: 'skipped' } | { readonly status: 'not_tried_yet' });

export interface AnswerAccepted {
  /** True when this exact answer had already been recorded (for example after a lost reply). */
  readonly duplicate: boolean;
  readonly session: SessionView;
}

export interface AreaView {
  readonly name: string;
  readonly statusText: string;
  /** Category for the visual marker only; always shown with its words. */
  readonly level: 'higher' | 'middle' | 'lower' | 'mixed' | 'none';
  readonly answers: number;
  readonly note: string | null;
}

export interface CareerView {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly distinction: string;
  readonly notes: readonly string[];
  readonly reasons: readonly string[];
  readonly howFirm: readonly string[];
  readonly sharesAnswersWith: readonly string[];
  readonly tryThis: string | null;
}

export interface CareerGroupView {
  readonly id: 'leading_stronger' | 'leading_promising' | 'early_signs' | 'not_suggested' | 'possible_alternative' | 'worth_exploring' | 'less_reflected' | 'insufficient_evidence';
  readonly title: string;
  readonly meaning: string;
  readonly nextStep: string;
  readonly careers: readonly CareerView[];
}

export interface ResultView {
  readonly mode: ServiceMode;
  readonly ended: 'completed' | 'stopped_early';
  readonly questionsSeen: number;
  readonly interestAnswered: number;
  readonly skipped: number;
  readonly notTriedYet: number;
  readonly draftQuestionsShown: number;
  /** Set when the answers cannot support a suggestion, or only a tentative one. */
  readonly headline: { readonly title: string; readonly text: string; readonly findings: readonly string[] } | null;
  readonly suggestsDirections: boolean;
  /** Alphabetical inside each group; never ranked, never scored. All 16 directions appear exactly once. */
  readonly groups: readonly CareerGroupView[];
  readonly sharedAnswers: readonly string[];
  readonly areas: readonly AreaView[];
  readonly thinking: readonly AreaView[];
  readonly workStyle: readonly AreaView[];
  readonly learning: readonly { readonly text: string; readonly answer: string }[];
  readonly experience: readonly { readonly text: string; readonly answer: string }[];
  readonly exploreNext: readonly string[];
  readonly nextSteps: readonly string[];
  readonly limitations: string;
}
