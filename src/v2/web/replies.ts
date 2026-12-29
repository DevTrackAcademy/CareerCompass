/**
 * DevTrack V2 web app — checks every reply before anything of it is shown (M90).
 *
 * A reply is used completely or not at all: a question without its text, or a summary without its limits, would mislead.
 * Nothing is filled in. Only four texts are optional (`maybe`): the screens leave their place out when they are missing.
 * Fields this version does not know are dropped, so a newer server does no harm.
 */
import type { AnswerAccepted, ApiErrorCode, AreaView, AvailabilityView, CareerGroupView, CareerView, CreatedSession, QuestionView, ResultView, SessionView } from '../server/contracts.ts';

export class UnusableReply extends Error {}

type Read<T> = (value: unknown) => T;

function refuse(): never {
  throw new UnusableReply('unusable reply');
}
const need = (ok: boolean): void => {
  if (!ok) refuse();
};

const text: Read<string> = (v) => (typeof v === 'string' && v.trim() !== '' ? v : refuse());
/** Optional text: '' when it is missing. A value of another type is still refused. */
const maybe: Read<string> = (v) => (v === undefined || v === null ? '' : typeof v === 'string' ? v.trim() === '' ? '' : v : refuse());
const flag: Read<boolean> = (v) => (typeof v === 'boolean' ? v : refuse());
const count: Read<number> = (v) => (typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : refuse());
const oneOf = <T extends string>(...allowed: readonly T[]): Read<T> => (v) => ((allowed as readonly unknown[]).includes(v) ? (v as T) : refuse());
const orNull = <T>(read: Read<T>): Read<T | null> => (v) => (v === null ? null : read(v));
const list = <T>(read: Read<T>, min = 0): Read<readonly T[]> => (v) => (Array.isArray(v) && v.length >= min ? Array.from(v, read) : refuse());
const shape = <T extends object>(fields: { readonly [K in keyof T]-?: Read<T[K]> }): Read<T> => (v) => {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return refuse();
  return Object.fromEntries(Object.entries(fields).map(([k, read]) => [k, (read as Read<unknown>)(Object.hasOwn(v, k) ? (v as Record<string, unknown>)[k] : undefined)])) as T;
};
const different = (values: readonly string[]): boolean => new Set(values).size === values.length;

const mode = oneOf('student', 'demonstration');

const availability = shape<AvailabilityView>({ available: flag, mode, message: text, maxQuestions: count, consent: orNull(shape({ version: text, statements: list(text, 1) })) });
export const readAvailability: Read<AvailabilityView> = (v) => {
  const a = availability(v);
  // Never start a student session without the text to agree to.
  need(!(a.available && a.mode === 'student' && a.consent === null));
  return a;
};

const question = shape<QuestionView>({
  position: count, itemId: text, text, kind: oneOf('rating', 'experience'), options: list(shape({ value: text, label: text }), 2), allowNotTriedYet: flag, stage: count, stageTitle: text, stageIntro: maybe, why: maybe, draft: flag,
});
const session = shape<SessionView>({ state: oneOf('in_progress', 'completed', 'stopped_early'), mode, answered: count, maxQuestions: count, question: orNull(question), expiresAt: maybe });
export const readSession: Read<SessionView> = (v) => {
  const s = session(v);
  const q = s.question;
  // Exactly the sessions in progress have a question, and it is the next one.
  need((s.state === 'in_progress') === (q !== null));
  if (q !== null) need(q.position === s.answered && q.stage >= 1 && q.stage <= 6 && different(q.options.map((o) => o.value)) && different(q.options.map((o) => o.label)));
  return s;
};

const created = shape<CreatedSession>({ token: text, session: readSession });
export const readCreated: Read<CreatedSession> = (v) => {
  const c = created(v);
  need(/^[A-Za-z0-9_-]{43}$/.test(c.token) && c.session.state === 'in_progress');
  return c;
};

/** `position`: the answer that was sent. A reply in which it is not counted does not confirm it. */
export const readAccepted = (position: number): Read<AnswerAccepted> => (v) => {
  const a = shape<AnswerAccepted>({ duplicate: flag, session: readSession })(v);
  need(a.session.answered > position);
  return a;
};

export const readFinished: Read<SessionView> = (v) => {
  const s = readSession(v);
  need(s.state !== 'in_progress');
  return s;
};

const DIRECTIONS = 16;
const SUGGESTING = ['leading_stronger', 'leading_promising', 'early_signs'];
const area = shape<AreaView>({ name: text, statusText: text, level: oneOf('higher', 'middle', 'lower', 'mixed', 'none'), answers: count, note: orNull(text) });
const career = shape<CareerView>({
  id: text, name: text, description: text, distinction: text, notes: list(text), reasons: list(text, 1), howFirm: list(text), sharesAnswersWith: list(text), tryThis: (v) => maybe(v) || null,
});
/** Every group the server knows: a new one does not compile until it is added here. */
const GROUPS: Readonly<Record<CareerGroupView['id'], true>> = {
  leading_stronger: true, leading_promising: true, early_signs: true, not_suggested: true, possible_alternative: true, worth_exploring: true, less_reflected: true, insufficient_evidence: true,
};
const group = shape<CareerGroupView>({
  id: oneOf(...(Object.keys(GROUPS) as CareerGroupView['id'][])), title: text, meaning: text, nextStep: text, careers: list(career, 1),
});
const own = list(shape({ text, answer: text }));
const result = shape<ResultView>({
  mode, ended: oneOf('completed', 'stopped_early'), questionsSeen: count, interestAnswered: count, skipped: count, notTriedYet: count, draftQuestionsShown: count,
  headline: orNull(shape({ title: text, text: maybe, findings: list(text) })),
  suggestsDirections: flag, groups: list(group, 1), sharedAnswers: list(text), areas: list(area, 1), thinking: list(area), workStyle: list(area), learning: own, experience: own, exploreNext: list(text), nextSteps: list(text, 1), limitations: text,
});
export const readResult: Read<ResultView> = (v) => {
  const r = result(v);
  const ids = r.groups.flatMap((g) => g.careers.map((c) => c.id));
  // Every direction exactly once, and no suggestion where the server says that none can be made.
  need(ids.length === DIRECTIONS && different(ids) && different(r.groups.map((g) => g.id)) && (r.suggestsDirections || !r.groups.some((g) => SUGGESTING.includes(g.id))));
  return r;
};

const CODES: Readonly<Record<ApiErrorCode, true>> = {
  RELEASE_BLOCKED: true, INVALID_REQUEST: true, TOO_LARGE: true, UNSUPPORTED_MEDIA_TYPE: true, FORBIDDEN_ORIGIN: true, SESSION_NOT_FOUND: true, SESSION_EXPIRED: true, SESSION_FINISHED: true, RESULT_NOT_READY: true,
  OUT_OF_ORDER: true, ANSWER_CONFLICT: true, VERSION_CHANGED: true, RATE_LIMITED: true, BUSY: true, NOT_FOUND: true, METHOD_NOT_ALLOWED: true, INTERNAL: true,
};
/** The error of a refused request, or undefined when it is not one of DevTrack's own. Its text is '' when missing. */
export function readError(value: unknown): { readonly code: ApiErrorCode; readonly message: string } | undefined {
  try {
    const { error } = shape<{ error: { code: ApiErrorCode; message: string } }>({ error: shape({ code: (v) => (typeof v === 'string' && Object.hasOwn(CODES, v) ? (v as ApiErrorCode) : refuse()), message: (v) => (typeof v === 'string' ? v.trim() : '') }) })(value);
    return error;
  } catch {
    return undefined;
  }
}
