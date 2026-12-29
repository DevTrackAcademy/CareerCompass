/** Mega missions 27 and 29: the HTTP layer over real loopback requests. Sessions are SYNTHETIC. */
import { request } from 'node:http';
import { afterEach, describe, expect, it } from 'vitest';
import { API_PREFIX, type QuestionView } from '../../../src/v2/server/contracts.ts';
import { faultOf, parseAnswer, parseStart } from '../../../src/v2/server/httpApp.ts';
import { answerFor, demoService, serve, studentService, varied, type TestServer } from './helpers.ts';

let open: TestServer[] = [];
const up = async (...args: Parameters<typeof serve>): Promise<TestServer> => {
  const s = await serve(...args);
  open.push(s);
  return s;
};
afterEach(async () => {
  await Promise.all(open.map((s) => s.close()));
  open = [];
});
const P = API_PREFIX;
const begin = async (s: TestServer): Promise<{ token: string; question: QuestionView }> => {
  const r = await s.call('POST', `${P}/sessions`, { body: { acknowledged: true } });
  expect(r.status).toBe(201);
  return { token: r.body.token, question: r.body.session.question };
};
/** A request with a chosen Host header (fetch does not allow one). */
const withHost = (port: number, host: string): Promise<number> =>
  new Promise((resolve, reject) => {
    request({ host: '127.0.0.1', port, path: `${P}/health`, headers: { host } }, (res) => {
      res.resume();
      resolve(res.statusCode ?? 0);
    }).on('error', reject).end();
  });

describe('a full journey over HTTP', () => {
  it('start, answer, repeat, reload, finish, read the result, delete', async () => {
    const s = await up(demoService().service);
    expect((await s.call('GET', `${P}/availability`)).body).toMatchObject({ available: true, mode: 'demonstration' });
    const { token, question } = await begin(s);
    let current: QuestionView | null = question;
    const first = await s.call('POST', `${P}/session/answers`, { token, body: answerFor(question, varied) });
    expect(await s.call('POST', `${P}/session/answers`, { token, body: answerFor(question, varied) })).toMatchObject({ status: 200, body: { duplicate: true } });
    current = first.body.session.question;
    expect((await s.call('GET', `${P}/session`, { token })).body).toEqual(first.body.session);
    expect(await s.call('GET', `${P}/session/result`, { token })).toMatchObject({ status: 409, body: { error: { code: 'RESULT_NOT_READY' } } });
    while (current !== null) current = (await s.call('POST', `${P}/session/answers`, { token, body: answerFor(current, varied) })).body.session.question;
    const result = await s.call('GET', `${P}/session/result`, { token });
    expect(result.body.ended).toBe('completed');
    expect((await s.call('DELETE', `${P}/session`, { token })).status).toBe(204);
    expect((await s.call('GET', `${P}/session/result`, { token })).status).toBe(401);
  });

  it('twenty identical answers sent together are stored once', async () => {
    const { service } = demoService();
    const s = await up(service);
    const { token, question } = await begin(s);
    const all = await Promise.all(Array.from({ length: 20 }, () => s.call('POST', `${P}/session/answers`, { token, body: answerFor(question, varied) })));
    expect(all.every((r) => r.status === 200)).toBe(true);
    expect(all.filter((r) => r.body.duplicate === false)).toHaveLength(1);
    expect(service.getSession(token).answered).toBe(1);
  });
});

describe('release gate over HTTP', () => {
  it('student mode refuses to create a session, with a plain message and no internal reason', async () => {
    const s = await up(studentService());
    const r = await s.call('POST', `${P}/sessions`, { body: { acknowledged: true, consentVersion: 'consent-v1' } });
    expect(r).toMatchObject({ status: 403, body: { error: { code: 'RELEASE_BLOCKED' } } });
    expect(r.text).not.toMatch(/Policy B|RD-|hash|governance/i);
  });

  it('no header, query or body field turns student mode into a demonstration', async () => {
    const s = await up(studentService());
    for (const attempt of [
      s.call('POST', `${P}/sessions?mode=demonstration&dev-demo=1`, { body: { acknowledged: true } }),
      s.call('POST', `${P}/sessions`, { body: { acknowledged: true }, headers: { 'x-mode': 'demonstration', 'x-dev-demo': '1' } }),
    ]) expect((await attempt).status).toBe(403);
    expect((await s.call('POST', `${P}/sessions`, { body: { acknowledged: true, mode: 'demonstration' } })).status).toBe(400);
    expect((await s.call('GET', `${P}/availability?mode=demonstration`)).body.mode).toBe('student');
  });
});

describe('protections', () => {
  it('refuses a foreign Host (DNS rebinding) and a foreign Origin', async () => {
    const s = await up(demoService().service);
    expect(await withHost(s.port, `127.0.0.1:${s.port}`)).toBe(200);
    expect(await withHost(s.port, 'attacker.example')).toBe(403);
    expect(await withHost(s.port, `attacker.example:${s.port}`)).toBe(403);
    expect((await s.call('POST', `${P}/sessions`, { body: { acknowledged: true }, headers: { origin: 'https://attacker.example' } })).body.error.code).toBe('FORBIDDEN_ORIGIN');
    expect((await s.call('POST', `${P}/sessions`, { body: { acknowledged: true }, headers: { origin: 'null' } })).status).toBe(403);
    expect((await s.call('POST', `${P}/sessions`, { body: { acknowledged: true }, headers: { origin: `http://127.0.0.1:${s.port}` } })).status).toBe(201);
  });

  it('sends security headers, never caches API replies and never allows other sites', async () => {
    const s = await up(demoService().service);
    const { headers } = await s.call('GET', `${P}/availability`);
    expect(headers.get('content-security-policy')).toMatch(/default-src 'none'.*frame-ancestors 'none'/);
    expect(headers.get('content-security-policy')).not.toMatch(/unsafe|\*/);
    expect(headers.get('x-content-type-options')).toBe('nosniff');
    expect(headers.get('cache-control')).toBe('no-store');
    expect(headers.get('x-powered-by')).toBeNull();
    expect(headers.get('access-control-allow-origin')).toBeNull();
  });

  it('refuses malformed, oversized and wrongly typed requests without revealing internals', async () => {
    const s = await up(demoService().service);
    const { token } = await begin(s);
    const post = (o: Parameters<TestServer['call']>[2]) => s.call('POST', `${P}/session/answers`, { token, ...o });
    expect(await post({ raw: '{"position":' })).toMatchObject({ status: 400, body: { error: { code: 'INVALID_REQUEST' } } });
    expect((await post({ raw: '"text"' })).status).toBe(400);
    expect((await post({ raw: '[]' })).status).toBe(400);
    expect((await post({ raw: '{"__proto__":{"position":0},"itemId":"x","status":"skipped"}' })).status).toBe(400);
    expect((await post({ raw: JSON.stringify({ a: 'x'.repeat(5000) }) })).body.error.code).toBe('TOO_LARGE');
    expect((await post({ raw: 'a=1', headers: { 'content-type': 'application/x-www-form-urlencoded' } })).status).toBe(415);
    expect((await s.call('GET', '/%')).text).not.toMatch(/at .*:\d+:\d+|node_modules/);
  });

  it('answers unknown addresses and methods properly; administrative addresses do not exist', async () => {
    const s = await up(demoService().service);
    expect((await s.call('PUT', `${P}/session`)).headers.get('allow')).toBe('GET, DELETE');
    expect((await s.call('PUT', `${P}/session`)).status).toBe(405);
    for (const path of [`${P}/admin`, `${P}/sessions/1`, `${P}/events`, '/admin', '/src/v2/cli/server.ts', '/..%2fpackage.json']) expect((await s.call('GET', path)).status, path).toBe(404);
  });

  it('a missing, malformed or foreign token opens nothing', async () => {
    const s = await up(demoService().service);
    const { token } = await begin(s);
    expect((await s.call('GET', `${P}/session`)).status).toBe(401);
    expect((await s.call('GET', `${P}/session?token=${token}`)).status).toBe(401);
    expect((await s.call('GET', `${P}/session`, { headers: { authorization: `Basic ${token}` } })).status).toBe(401);
    expect((await s.call('GET', `${P}/session`, { token: token.split('').reverse().join('') })).status).toBe(401);
  });

  it('limits request and session-creation rates, then recovers', async () => {
    let t = 0;
    const s = await up(demoService().service, { rate: { perMinute: 6, newSessionsPerMinute: 2 }, now: () => t });
    await begin(s);
    await begin(s);
    const third = await s.call('POST', `${P}/sessions`, { body: { acknowledged: true } });
    expect([third.status, third.headers.get('retry-after')]).toEqual([429, '60']);
    for (let i = 0; i < 3; i += 1) expect((await s.call('GET', `${P}/health`)).status).toBe(200);
    expect((await s.call('GET', `${P}/health`)).status).toBe(429);
    t = 60_000;
    await begin(s);
  });

  it('an unexpected failure is a plain message; logs hold no token, answer, question or error text', async () => {
    const { service } = demoService();
    const s = await up(service);
    const { token, question } = await begin(s);
    await s.call('POST', `${P}/session/answers`, { token, body: answerFor(question) });
    service.getSession = () => {
      throw new Error('secret internal detail');
    };
    const r = await s.call('GET', `${P}/session`, { token });
    expect(r).toMatchObject({ status: 500, body: { error: { code: 'INTERNAL' } } });
    expect(r.text).not.toContain('secret');
    await s.call('GET', `/nothing/${token}`);
    const logs = JSON.stringify(s.logs);
    for (const hidden of [token, question.itemId, 'secret', '127.0.0.1']) expect(logs).not.toContain(hidden);
    expect(s.logs.at(-1)).toMatchObject({ route: '(other)', status: 404 });
    expect(s.logs.find((l) => l.status === 500)?.requestId).toBe(r.body.error.requestId);
    // The operator can find the fault; ordinary refusals carry none.
    expect(s.logs.find((l) => l.status === 500)?.fault).toMatch(/^Error at httpApp\.test\.ts:\d+$/);
    expect(s.logs.filter((l) => l.fault !== undefined)).toHaveLength(1);
  });

  it('the logged fault never contains the message, even one shaped like a code position', () => {
    const e = new TypeError('answer 4\n    at /x/token.ts:1:1');
    expect(faultOf(e)).toMatch(/^TypeError at httpApp\.test\.ts:\d+$/);
    e.stack = undefined;
    expect(faultOf(e)).toBe('TypeError');
    e.name = 'secret 123';
    expect(faultOf(e)).toBe('Error');
    expect(faultOf('secret')).toBe('not an Error object');
  });
});

describe('body checks', () => {
  it('accepts exactly the documented shapes', () => {
    expect(parseAnswer({ position: 0, itemId: 'a_1', status: 'answered', value: '3' })).toBeDefined();
    expect(parseAnswer({ position: 49, itemId: 'a', status: 'skipped' })).toBeDefined();
    const bad: unknown[] = [null, 'x', [], {}, { position: -1, itemId: 'a', status: 'skipped' }, { position: 50, itemId: 'a', status: 'skipped' }, { position: 0.5, itemId: 'a', status: 'skipped' }, { position: '0', itemId: 'a', status: 'skipped' },
      { position: 0, itemId: 'a b', status: 'skipped' }, { position: 0, itemId: 'a', status: 'skipped', value: '1' }, { position: 0, itemId: 'a', status: 'answered' }, { position: 0, itemId: 'a', status: 'answered', value: 3 },
      { position: 0, itemId: 'a', status: 'answered', value: 'x'.repeat(101) }, { position: 0, itemId: 'a', status: 'done' }, { position: 0, itemId: 'a', status: 'skipped', name: 'someone' }];
    for (const b of bad) expect(parseAnswer(b), JSON.stringify(b)).toBeUndefined();
    expect(parseStart({ acknowledged: true })).toEqual({ acknowledged: true });
    for (const b of [undefined, {}, { acknowledged: 'true' }, { acknowledged: true, email: 'x' }, { acknowledged: true, consentVersion: 'a b' }, { acknowledged: true, consentVersion: 1 }]) expect(parseStart(b)).toBeUndefined();
  });
});
