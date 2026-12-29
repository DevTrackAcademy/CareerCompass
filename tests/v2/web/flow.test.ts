/** Mega mission 26: screen flow and API client, without a browser. */
import { describe, expect, it } from 'vitest';
import type { QuestionView, SessionView } from '../../../src/v2/server/contracts.ts';
import { DEFAULT_LIMITS } from '../../../src/v2/server/assessmentService.ts';
import { ApiFailure, createApi, OFFLINE_MESSAGE } from '../../../src/v2/web/api.ts';
import { IDLE_HOURS } from '../../../src/v2/web/copy.ts';
import { flow, INITIAL, type FlowAction, type FlowState } from '../../../src/v2/web/flow.ts';

const question = (stage: number, position = 0): QuestionView => ({ position, itemId: 'q', text: 'Text', kind: 'rating', options: [{ value: '1', label: 'A' }], allowNotTriedYet: false, stage, stageTitle: 'T', stageIntro: 'I', why: 'W', draft: true });
const session = (over: Partial<SessionView> = {}): SessionView => ({ state: 'in_progress', mode: 'demonstration', answered: 0, maxQuestions: 50, question: question(1), expiresAt: '', ...over });
const open = { available: true, mode: 'demonstration', message: '', maxQuestions: 50, consent: null } as const;
const go = (...actions: FlowAction[]): FlowState => actions.reduce(flow, INITIAL);

describe('screen flow', () => {
  it('opens the welcome screen only when the server says it is available', () => {
    expect(go({ type: 'available', availability: open }).screen.name).toBe('welcome');
    expect(go({ type: 'available', availability: { ...open, available: false, mode: 'student', message: 'Not yet' } }).screen).toEqual({ name: 'blocked', message: 'Not yet' });
  });

  it('introduces each part once, before its first question', () => {
    let s = go({ type: 'available', availability: open }, { type: 'session', session: session() });
    expect(s.screen.name).toBe('stage');
    s = flow(s, { type: 'stage_read' });
    expect(s.screen.name).toBe('question');
    s = flow(s, { type: 'session', session: session({ question: question(1, 1) }) });
    expect(s.screen.name).toBe('question');
    s = flow(s, { type: 'session', session: session({ question: question(3, 2) }) });
    expect(s.screen.name).toBe('stage');
    expect(flow(s, { type: 'session', session: session({ state: 'completed', question: null }) }).screen.name).toBe('done');
  });

  it('a stored session is offered, not resumed silently; a finished one goes to its summary', () => {
    expect(go({ type: 'known', availability: open }, { type: 'restored', session: session() })).toMatchObject({ screen: { name: 'welcome_back' }, availability: open });
    expect(go({ type: 'restored', session: session({ state: 'stopped_early', question: null }) }).screen.name).toBe('done');
  });

  it('a lost connection keeps the question on screen; a lost session or a closed gate does not', () => {
    const at = go({ type: 'session', session: session() }, { type: 'stage_read' }, { type: 'busy' });
    expect(at.busy).toBe(true);
    expect(flow(at, { type: 'failed', code: 'OFFLINE', message: 'm' })).toMatchObject({ screen: at.screen, busy: false, notice: 'm' });
    expect(flow(at, { type: 'failed', code: 'SESSION_EXPIRED', message: 'm' }).screen).toEqual({ name: 'ended', reason: 'expired' });
    expect(flow(at, { type: 'failed', code: 'VERSION_CHANGED', message: 'm' }).screen).toEqual({ name: 'ended', reason: 'changed' });
    expect(flow(at, { type: 'failed', code: 'RELEASE_BLOCKED', message: 'm' }).screen).toEqual({ name: 'blocked', message: 'm' });
    expect(flow(INITIAL, { type: 'failed', code: 'OFFLINE', message: 'm' }).screen).toEqual({ name: 'unreachable', message: 'm' });
  });

  it('"Try again" is withdrawn when the choice changes, so an old answer cannot be sent in place of the new one', () => {
    const failed = go({ type: 'session', session: session() }, { type: 'stage_read' }, { type: 'busy' }, { type: 'failed', code: 'OFFLINE', message: 'm' });
    expect(failed.canRetry).toBe(true);
    expect(flow(failed, { type: 'choice_changed' })).toMatchObject({ screen: failed.screen, notice: null, canRetry: false });
    const saving = flow(failed, { type: 'busy' });
    expect(flow(saving, { type: 'choice_changed' })).toBe(saving);
  });

  it('a message about an already saved answer moves on with the question and offers no "Try again"', () => {
    const told = go({ type: 'session', session: session() }, { type: 'stage_read' }, { type: 'session', session: session({ question: question(1, 1) }), notice: 'Kept' });
    expect(told).toMatchObject({ screen: { name: 'question' }, notice: 'Kept', canRetry: false });
    expect(flow(told, { type: 'choice_changed' })).toBe(told);
    expect(flow(told, { type: 'session', session: session({ question: question(1, 2) }) }).notice).toBeNull();
  });

  it('a problem at the start: no reply and an unusable reply are told apart, and trying again stays on that screen', () => {
    const offline = flow(INITIAL, { type: 'failed', code: 'OFFLINE', message: 'm' });
    for (const code of ['UNUSABLE_REPLY', 'INTERNAL', 'BUSY'] as const) expect(flow(INITIAL, { type: 'failed', code, message: 'm' }).screen).toEqual({ name: 'problem', message: 'm' });
    const again = flow(offline, { type: 'busy' });
    expect(again).toMatchObject({ screen: offline.screen, busy: true });
    expect(flow(again, { type: 'failed', code: 'UNUSABLE_REPLY', message: 'n' }).screen).toEqual({ name: 'problem', message: 'n' });
    expect(flow(again, { type: 'available', availability: open }).screen.name).toBe('welcome');
  });

  it('while a failed request is repeated its message stays (so does the focus); any other request clears it', () => {
    const failed = go({ type: 'session', session: session() }, { type: 'stage_read' }, { type: 'busy' }, { type: 'failed', code: 'UNUSABLE_REPLY', message: 'm' });
    expect(flow(failed, { type: 'busy', again: true })).toMatchObject({ busy: true, notice: 'm', canRetry: true });
    expect(flow(failed, { type: 'busy' })).toMatchObject({ busy: true, notice: null, canRetry: false });
    expect(flow(flow(failed, { type: 'busy', again: true }), { type: 'session', session: session({ question: question(1, 1) }) })).toMatchObject({ busy: false, notice: null, canRetry: false });
  });

  it('the privacy text states the real time limit', () => expect(IDLE_HOURS * 60 * 60 * 1000).toBe(DEFAULT_LIMITS.idleMs));
});

describe('API client', () => {
  const failure = async (send: typeof fetch): Promise<ApiFailure> => createApi(send).session('t').then(() => { throw new Error('should fail'); }, (e: ApiFailure) => e);
  it('sends the token in a header only, and no cookies', async () => {
    const seen: [string, RequestInit][] = [];
    const api = createApi(async (url, init) => { seen.push([String(url), init!]); return Response.json({ duplicate: false, session: session({ answered: 1, question: { ...question(1, 1), options: [{ value: '1', label: 'A' }, { value: '2', label: 'B' }] } }) }); });
    await api.answer('secret-token', { position: 0, itemId: 'q', status: 'skipped' });
    expect(seen[0]![0]).toBe('/api/v2/session/answers');
    expect(seen[0]![1]).toMatchObject({ method: 'POST', credentials: 'omit', headers: { Authorization: 'Bearer secret-token' }, body: '{"position":0,"itemId":"q","status":"skipped"}' });
  });
  it('turns every kind of failure into one plain error', async () => {
    expect(await failure(async () => { throw new TypeError('fetch failed'); })).toMatchObject({ code: 'OFFLINE', message: OFFLINE_MESSAGE });
    expect(await failure(async () => new Response('<html>', { status: 502 }))).toMatchObject({ code: 'OFFLINE' });
    expect(await failure(async () => Response.json({ error: { code: 'SESSION_EXPIRED', message: 'Gone.' } }, { status: 410 }))).toMatchObject({ code: 'SESSION_EXPIRED', message: 'Gone.' });
    expect(await failure(async () => Response.json(null, { status: 500 }))).toMatchObject({ code: 'INTERNAL' });
  });
});
