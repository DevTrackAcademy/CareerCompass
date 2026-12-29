/** M90: replies are checked before they are shown, and every failure has an honest message. SYNTHETIC sessions only. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AnswerRequest, SessionView } from '../../../src/v2/server/contracts.ts';
import { ANSWER_UNSURE, ApiFailure, createApi, DELETE_UNSURE, OFFLINE_MESSAGE, PLAIN_FAILURE, UNUSABLE_MESSAGE, type Api } from '../../../src/v2/web/api.ts';
import { readAccepted, readAvailability, readCreated, readFinished, readResult, readSession } from '../../../src/v2/web/replies.ts';
import { answerFor, demoService, lastOption, MODEL, runToEnd, serve, varied, type Pick, type TestServer } from '../server/helpers.ts';

type Path = readonly (string | number)[];
const copy = <T,>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
/** What really travels: the reply after JSON. */
const wire = (x: unknown): any => copy(x);

const { service } = demoService();
const created = wire(service.createSession({ acknowledged: true }));
const availability = wire(service.availability());
const accepted = ((): any => {
  const { token, session } = service.createSession({ acknowledged: true });
  return wire(service.submitAnswer(token, answerFor(session.question!)));
})();
const ended = (pick: Pick): { session: any; result: any } => {
  const { token } = service.createSession({ acknowledged: true });
  return { session: wire(runToEnd(service, token, pick)), result: wire(service.getResult(token)) };
};
/** A synthetic person drawn to a few areas only: the patterns that lead to suggestions. */
const targets = [...new Set(MODEL.items.flatMap((i) => (i.targetId === null ? [] : [i.targetId])))].sort();
const drawnTo = (n: number): Pick => (q) => {
  const item = MODEL.items.find((i) => i.id === q.itemId)!;
  if (q.kind !== 'rating') return varied(q);
  const high = item.targetId !== null && [targets[n], targets[(n + 1) % targets.length]].includes(item.targetId) === item.keyedHigh;
  return { status: 'answered', value: (high ? q.options.at(-1)! : q.options[0]!).value };
};
/** Which questions come is random, so whether a pattern leads to a suggestion can differ from run to run. Skipping everything never does. */
const finished = ended(() => ({ status: 'skipped' }));
const people = targets.map((_, n) => ended(drawnTo(n)).result);
const suggests = (r: any): boolean => r.suggestsDirections && r.groups.some((g: any) => /^(leading|early)/.test(g.id));
let suggesting = people.find(suggests);
for (let n = 0; suggesting === undefined && n < 200; n += 1) suggesting = [ended(drawnTo(n % targets.length)).result].find(suggests);
const CONSENT = { ...availability, available: true, mode: 'student', consent: { version: 'synthetic', statements: ['Synthetic statement.'] } };

/** Paths to every field, however deep. Of a list, its first and last entry stand for the rest. */
function fields(value: any, at: Path = []): Path[] {
  if (value === null || typeof value !== 'object') return [];
  const keys: (string | number)[] = Array.isArray(value) ? [...new Set([0, value.length - 1])].filter((i) => i >= 0) : Object.keys(value);
  return keys.flatMap((k) => [[...at, k], ...fields(value[k], [...at, k])]);
}
const at = (root: any, path: Path): any => path.reduce((o, k) => o[k], root);
function changed(root: any, path: Path, value: unknown): any {
  const next = copy(root);
  at(next, path.slice(0, -1))[path.at(-1)!] = value;
  return next;
}
function without(root: any, path: Path): any {
  const next = copy(root);
  const parent = at(next, path.slice(0, -1));
  if (Array.isArray(parent)) parent[path.at(-1) as number] = undefined;
  else delete parent[path.at(-1)!];
  return next;
}
const refused = (read: (v: unknown) => unknown, value: unknown): boolean => {
  try {
    read(value);
    return false;
  } catch {
    return true;
  }
};
/** The only fields that may be missing or empty. The screens leave their place out. */
const OPTIONAL = /(^|\.)(stageIntro|why|expiresAt|tryThis)$|^headline\.text$/;
/** Fields for which null is a real value. */
const NULLABLE = /(^|\.)(note|headline|consent)$/;

const REPLIES: readonly (readonly [string, any, (v: unknown) => unknown])[] = [
  ['availability', availability, readAvailability],
  ['availability with consent', CONSENT, readAvailability],
  ['a new session', created, readCreated],
  ['a running session', created.session, readSession],
  ['an accepted answer', accepted, readAccepted(0)],
  ['a finished session', finished.session, readFinished],
  ['a summary without a suggestion', finished.result, readResult],
  ['a summary with a suggestion', suggesting, readResult],
];

describe('real replies are accepted unchanged', () => {
  it.each(REPLIES)('%s', (_name, reply, read) => expect(read(reply)).toEqual(reply));

  it('every reply of many synthetic sessions, also stopped early at any point', () => {
    const picks: Pick[] = [varied, lastOption, (q) => ({ status: 'answered', value: q.options[0]!.value }), () => ({ status: 'skipped' }), (q) => (q.allowNotTriedYet ? { status: 'not_tried_yet' } : { status: 'skipped' })];
    for (const [n, pick] of picks.entries()) {
      for (const stopAt of [0, 1, 5 + n, 20, Infinity]) {
        const { token, session } = service.createSession({ acknowledged: true });
        let s: SessionView = session;
        while (s.question !== null && s.answered < stopAt) {
          const reply = wire(service.submitAnswer(token, answerFor(s.question, pick)));
          expect(readAccepted(s.question.position)(reply)).toEqual(reply);
          s = reply.session;
        }
        const end = wire(s.question === null ? s : service.finishEarly(token));
        expect(readFinished(end)).toEqual(end);
        const result = wire(service.getResult(token));
        expect(readResult(result)).toEqual(result);
      }
    }
  });
});

describe('summaries of synthetic people drawn to different areas', () => {
  it('are accepted unchanged, with and without a suggestion', () => {
    expect(finished.result.suggestsDirections).toBe(false);
    expect(suggesting, 'one of the synthetic people should be given a suggestion').toBeDefined();
    for (const r of people) expect(readResult(r)).toEqual(r);
  });
});

describe('a partly wrong reply is refused as a whole', () => {
  it.each(REPLIES)('%s: every field, missing or of the wrong type', (_name, reply, read) => {
    const paths = fields(reply);
    expect(paths.length).toBeGreaterThan(3);
    const slipped: string[] = [];
    for (const path of paths) {
      const name = path.join('.');
      const value = at(reply, path);
      const note = (what: string, spoiled: unknown, mustRefuse = true): void => {
        if (refused(read, spoiled) !== mustRefuse) slipped.push(`${name}: ${what}`);
      };
      const optional = OPTIONAL.test(name);
      note('missing', without(reply, path), !optional);
      if (!NULLABLE.test(name) && value !== null) note('null', changed(reply, path, null), !optional);
      note('wrong type', changed(reply, path, typeof value === 'number' ? '1' : 1));
      note('an object', changed(reply, path, { unexpected: true }));
      if (typeof value === 'string') {
        note('empty', changed(reply, path, ''), !optional);
        note('blank', changed(reply, path, '  \n'), !optional);
      }
      if (typeof value === 'number') for (const x of [-1, 1.5]) note(String(x), changed(reply, path, x));
    }
    expect(slipped).toEqual([]);
  });

  it.each(REPLIES)('%s: something else entirely', (_name, _reply, read) => {
    for (const x of [undefined, null, '', 'ok', 0, true, [], {}, [{}], { error: {} }]) expect(refused(read, x), JSON.stringify(x)).toBe(true);
  });

  it('valid parts that contradict each other', () => {
    const s = created.session;
    const q = s.question;
    for (const [what, bad] of Object.entries({
      'in progress without a question': { ...s, question: null },
      'finished with a question': { ...s, state: 'completed' },
      'another position': { ...s, question: { ...q, position: 7 } },
      'one option': { ...s, question: { ...q, options: q.options.slice(0, 1) } },
      'the same option twice': { ...s, question: { ...q, options: [q.options[0], ...q.options] } },
      'no such part': { ...s, question: { ...q, stage: 7 } },
    })) expect(refused(readSession, bad), what).toBe(true);
    expect(refused(readCreated, { ...created, token: 'short' })).toBe(true);
    expect(refused(readAccepted(1), accepted), 'an answer that is not counted').toBe(true);
    expect(refused(readFinished, s), 'not finished').toBe(true);
    expect(refused(readAvailability, { ...CONSENT, consent: null }), 'students without a consent text').toBe(true);
    const r = finished.result;
    expect(refused(readResult, { ...r, groups: r.groups.slice(1) }), 'directions missing').toBe(true);
    expect(refused(readResult, { ...r, groups: [r.groups[0], ...r.groups] }), 'directions twice').toBe(true);
    expect(refused(readResult, { ...suggesting, suggestsDirections: false }), 'a suggestion the server withdrew').toBe(true);
    expect(refused(readResult, { ...r, suggestsDirections: false, groups: r.groups.map((g: any, i: number) => (i === 0 ? { ...g, id: 'leading_stronger' } : g)) })).toBe(true);
  });

  it('unknown extra fields are dropped, not shown', () => {
    expect(readSession({ ...created.session, extra: 'x' })).toEqual(created.session);
  });
});

describe('what the person is told', () => {
  const ANSWER: AnswerRequest = answerFor(created.session.question);
  const reply = (body: unknown, status = 200): Response => (typeof body === 'string' ? new Response(body, { status }) : Response.json(body, { status }));
  const failure = (send: () => Promise<Response>, use: (api: Api) => Promise<unknown>): Promise<ApiFailure> => use(createApi(send)).then(() => { throw new Error('should have failed'); }, (e: ApiFailure) => e);
  const cut = (): Response => new Response(new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode('{"dup')); c.error(new TypeError('cut')); } }));
  const answer = (api: Api): Promise<unknown> => api.answer('t', ANSWER);
  const load = (api: Api): Promise<unknown> => api.availability();

  it.each([
    ['null', () => reply(null)], ['an empty reply', () => reply('')], ['malformed JSON', () => reply('{"duplicate":')], ['an HTML page', () => reply('<html>Sign in</html>')], ['an empty object', () => reply({})],
    ['the question text missing', () => reply(without(accepted, ['session', 'question', 'text']))], ['an unexpected 204', () => new Response(null, { status: 204 })],
  ])('%s is never shown, and an answer is never reported as saved', async (_name, make) => {
    expect(await failure(async () => make(), load)).toMatchObject({ code: 'UNUSABLE_REPLY', message: UNUSABLE_MESSAGE });
    expect(await failure(async () => make(), answer)).toMatchObject({ code: 'UNUSABLE_REPLY', message: `${UNUSABLE_MESSAGE} ${ANSWER_UNSURE}` });
  });

  it('no connection, a reply that breaks off and a gateway error are "could not reach", without a promise about answers', async () => {
    for (const send of [async () => { throw new TypeError('fetch failed'); }, async () => { throw new DOMException('timed out', 'TimeoutError'); }, async () => cut(), async () => reply('<html>', 502), async () => reply('', 503), async () => reply('', 504)]) {
      expect(await failure(send, load)).toMatchObject({ code: 'OFFLINE', message: OFFLINE_MESSAGE });
      expect(await failure(send, answer)).toMatchObject({ code: 'OFFLINE', message: `${OFFLINE_MESSAGE} ${ANSWER_UNSURE}` });
    }
    expect(OFFLINE_MESSAGE).not.toMatch(/safe|saved/);
  });

  it('technical text of an unknown or incomplete error is not shown', async () => {
    for (const [status, body] of [[500, { error: { code: 'E_DB', message: 'SQLITE_CORRUPT at C:/x.ts' } }], [500, { error: 'SQLITE_CORRUPT' }], [418, { message: 'SQLITE_CORRUPT' }], [404, 'SQLITE_CORRUPT'], [500, { error: { code: 'toString', message: 'SQLITE_CORRUPT' } }], [500, null]] as const) {
      const e = await failure(async () => reply(body, status), load);
      expect(e).toMatchObject({ code: 'INTERNAL', message: PLAIN_FAILURE });
    }
  });

  it('a known error without its text keeps its meaning', async () => {
    for (const message of [undefined, null, '', ' ', 5]) {
      expect(await failure(async () => reply({ error: { code: 'SESSION_EXPIRED', message } }, 401), load)).toMatchObject({ code: 'SESSION_EXPIRED', message: PLAIN_FAILURE });
      expect((await failure(async () => reply({ error: { code: 'RELEASE_BLOCKED', message } }, 403), load)).message).toContain('not open to students');
    }
    expect(await failure(async () => reply({ error: { code: 'RELEASE_BLOCKED', message: 'Not open yet.' } }, 403), load)).toMatchObject({ message: 'Not open yet.' });
  });

  it('answers count as deleted only when the server confirms it', async () => {
    const remove = (api: Api): Promise<unknown> => api.remove('t');
    await expect(createApi(async () => new Response(null, { status: 204 })).remove('t')).resolves.toBeUndefined();
    for (const body of [{}, null, '', '<html>']) expect(await failure(async () => reply(body), remove)).toMatchObject({ code: 'UNUSABLE_REPLY', message: `${UNUSABLE_MESSAGE} ${DELETE_UNSURE}` });
    expect((await failure(async () => { throw new TypeError('x'); }, remove)).message).toContain(DELETE_UNSURE);
  });
});

describe('interrupted journeys against the real server', () => {
  let server: TestServer | undefined;
  afterEach(async () => {
    vi.restoreAllMocks();
    await server?.close();
    server = undefined;
  });
  /** The page's own client, with the network in our hands: `lose` = the server does the work, its reply is lost. */
  async function connect(): Promise<{ api: Api; lose: (how: () => Response | never) => void; clock: { t: number } }> {
    const demo = demoService();
    server = await serve(demo.service);
    const { port } = server;
    let next: (() => Response | never) | null = null;
    const api = createApi(async (url, init) => {
      const r = await fetch(`http://127.0.0.1:${port}${String(url)}`, init);
      if (next === null) return r;
      await r.text();
      const how = next;
      next = null;
      return how();
    });
    return { api, lose: (how) => { next = how; }, clock: demo.clock };
  }

  it.each([
    ['the connection is lost', (): never => { throw new TypeError('x'); }, 'OFFLINE'],
    ['the reply breaks off', cutReply, 'OFFLINE'],
    ['the reply is only partly right', (): Response => Response.json(without(accepted, ['session', 'question', 'options'])), 'UNUSABLE_REPLY'],
  ])('after saving, %s: earlier answers stay, and trying again counts the answer once', async (_name, how, code) => {
    const { api, lose } = await connect();
    const { token, session } = await api.start(undefined);
    const first = await api.answer(token, answerFor(session.question!));
    const second = answerFor(first.session.question!);
    lose(how);
    await expect(api.answer(token, second)).rejects.toMatchObject({ code });
    const again = await api.answer(token, second);
    expect(again.duplicate).toBe(true);
    expect(again.session.answered).toBe(2);
    expect((await api.answer(token, answerFor(again.session.question!))).session.answered).toBe(3);
  });

  it('two sends at the same time are counted once', async () => {
    const { api } = await connect();
    const { token, session } = await api.start(undefined);
    const a = answerFor(session.question!);
    const both = await Promise.all([api.answer(token, a), api.answer(token, a)]);
    expect(both.map((x) => x.duplicate).sort()).toEqual([false, true]);
    expect((await api.session(token)).answered).toBe(1);
  });

  it('a session that expires on the way is said to be over', async () => {
    const { api, clock } = await connect();
    const { token, session } = await api.start(undefined);
    clock.t += 3 * 60 * 60 * 1000;
    const e = await api.answer(token, answerFor(session.question!)).catch((x: ApiFailure) => x);
    expect(['SESSION_EXPIRED', 'SESSION_NOT_FOUND']).toContain((e as ApiFailure).code);
  });

  it('a lost reply to "delete" can be repeated; then the session is gone', async () => {
    const { api, lose } = await connect();
    const { token } = await api.start(undefined);
    lose(() => { throw new TypeError('x'); });
    await expect(api.remove(token)).rejects.toMatchObject({ code: 'OFFLINE' });
    await expect(api.remove(token)).rejects.toMatchObject({ code: 'SESSION_NOT_FOUND' });
  });
});

function cutReply(): Response {
  return new Response(new ReadableStream({ start(c) { c.error(new TypeError('cut')); } }));
}
