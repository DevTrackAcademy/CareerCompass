/**
 * Security regression suite for the local V2 server (M51). It replaces the checks that were made by hand.
 *
 * Safe to run anywhere: synthetic sessions, free loopback ports, temporary folders, no credentials, no network.
 * It is NOT a security audit. What it does not cover is listed in docs/v2/PHASE2_AND_8_CHECKS/SERVER_SECURITY_AND_LOAD_CHECKS.md.
 */
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { afterEach, describe, expect, it } from 'vitest';
import { hashToken } from '../../../src/v2/server/assessmentService.ts';
import { API_PREFIX as P, type QuestionView } from '../../../src/v2/server/contracts.ts';
import { createHttpApp } from '../../../src/v2/server/httpApp.ts';
import { SqliteSessionStore } from '../../../src/v2/server/sqliteStore.ts';
import { answerFor, demoService, MODEL, runToEnd, serve, studentService, varied, type Pick, type TestServer } from './helpers.ts';

let open: TestServer[] = [];
let folders: string[] = [];
const up = async (...args: Parameters<typeof serve>): Promise<TestServer> => {
  const s = await serve(...args);
  open.push(s);
  return s;
};
const temp = (): string => {
  const f = mkdtempSync(join(tmpdir(), 'devtrack-security-'));
  folders.push(f);
  return f;
};
afterEach(async () => {
  await Promise.all(open.map((s) => s.close()));
  for (const f of folders) rmSync(f, { recursive: true, force: true });
  open = [];
  folders = [];
});

const START = { acknowledged: true };
const begin = async (s: TestServer): Promise<{ token: string; question: QuestionView }> => {
  const r = await s.call('POST', `${P}/sessions`, { body: START });
  expect(r.status).toBe(201);
  return { token: r.body.token, question: r.body.session.question };
};
/** Sends the path exactly as written; fetch would tidy up "..". */
const rawGet = (port: number, path: string): Promise<{ status: number; text: string }> =>
  new Promise((resolve, reject) => {
    request({ host: '127.0.0.1', port, path }, (res) => {
      let text = '';
      res.setEncoding('utf8');
      res.on('data', (d: string) => (text += d));
      res.on('end', () => resolve({ status: res.statusCode ?? 0, text }));
    }).on('error', reject).end();
  });

/** Every route: what it needs, and what each kind of caller gets. A new route must be added here. */
const ROUTES = [
  { path: '/health', methods: ['get'], needsKey: false },
  { path: '/availability', methods: ['get'], needsKey: false },
  { path: '/sessions', methods: ['post'], needsKey: false },
  { path: '/session', methods: ['get', 'delete'], needsKey: true },
  { path: '/session/answers', methods: ['post'], needsKey: true },
  { path: '/session/finish', methods: ['post'], needsKey: true },
  { path: '/session/result', methods: ['get'], needsKey: true },
] as const;
const PROTECTED = ROUTES.filter((r) => r.needsKey).flatMap((r) => r.methods.map((m) => [m.toUpperCase(), r.path] as const));
const bodyFor = (method: string, path: string, q: QuestionView): { body?: unknown } => (method !== 'POST' ? {} : { body: path === '/session/answers' ? answerFor(q) : {} });

describe('every route', () => {
  it('is listed in this suite, so a new one cannot be added untested', () => {
    type Layer = { name: string; route?: { path: string; methods: Record<string, boolean> }; handle: { stack?: Layer[] } };
    const app = createHttpApp({ service: demoService().service, allowedHosts: [] }) as unknown as { _router: { stack: Layer[] } };
    const top = app._router.stack;
    expect(top.filter((l) => l.route !== undefined)).toEqual([]);
    const routers = top.filter((l) => l.handle.stack !== undefined);
    expect(routers).toHaveLength(1);
    const found = routers[0]!.handle.stack!.flatMap((l) => (l.route === undefined ? [] : [{ path: l.route.path, methods: Object.keys(l.route.methods).filter((m) => m !== '_all') }]));
    expect(found).toEqual(ROUTES.map(({ path, methods }) => ({ path, methods: [...methods] })));
  });

  it('refuses every other method, and never invites other sites', async () => {
    const s = await up(demoService().service);
    for (const { path, methods } of ROUTES) {
      for (const method of ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'].filter((m) => !(methods as readonly string[]).includes(m.toLowerCase()))) {
        const r = await s.call(method, `${P}${path}`, method === 'POST' ? { body: {} } : {});
        expect([r.status, r.headers.get('allow')], `${method} ${path}`).toEqual([405, methods.map((m) => m.toUpperCase()).join(', ')]);
        expect(r.headers.get('access-control-allow-origin'), `${method} ${path}`).toBeNull();
      }
    }
  });

  it('student mode: no route shows a question or starts anything, even with a demonstration key', async () => {
    const demo = await up(demoService().service);
    const { token, question } = await begin(demo);
    const student = await up(studentService());
    const replies = [
      ['GET /health', 200, await student.call('GET', `${P}/health`, { token })],
      ['GET /availability', 200, await student.call('GET', `${P}/availability`, { token })],
      ['POST /sessions', 403, await student.call('POST', `${P}/sessions`, { token, body: START })],
    ] as [string, number, Awaited<ReturnType<TestServer['call']>>][];
    for (const [m, path] of PROTECTED) replies.push([`${m} ${path}`, 401, await student.call(m, `${P}${path}`, { token, ...bodyFor(m, path, question) })]);
    expect(replies).toHaveLength(ROUTES.flatMap((r) => r.methods).length);
    for (const [name, status, r] of replies) {
      expect(r.status, name).toBe(status);
      expect(MODEL.items.filter((i) => r.text.includes(i.text) || r.text.includes(i.id)), name).toEqual([]);
    }
    expect(replies[1]![2].body).toMatchObject({ available: false, mode: 'student', consent: null });
  });

  it('student mode: other spellings, cookies, headers and fields do not open it', async () => {
    const s = await up(studentService());
    for (const path of ['/sessions/', '/SESSIONS', '//sessions', '/./sessions', '/sessions%2f', '/sessions;demo', '/sessions?devDemo=true', '/health/../sessions']) {
      const r = await s.call('POST', `${P}${path}`, { body: START });
      expect([403, 404], path).toContain(r.status);
      expect(r.body.token, path).toBeUndefined();
    }
    for (const headers of [{ cookie: 'mode=demonstration; devDemo=1' }, { 'x-http-method-override': 'GET' }, { 'x-forwarded-host': 'localhost' }, { 'x-original-url': `${P}/session` }] as Record<string, string>[]) {
      expect((await s.call('POST', `${P}/sessions`, { body: START, headers })).status, JSON.stringify(headers)).toBe(403);
    }
    for (const extra of ['"devDemo":true', '"mode":"demonstration"', '"policy":{}', '"__proto__":{"devDemo":true}', '"constructor":{}']) {
      expect((await s.call('POST', `${P}/sessions`, { raw: `{"acknowledged":true,${extra}}` })).status, extra).toBe(400);
    }
    for (const body of [{}, { acknowledged: false }, { acknowledged: 'true' }, { acknowledged: 1 }]) expect((await s.call('POST', `${P}/sessions`, { body })).status, JSON.stringify(body)).toBe(400);
  });
});

describe('keys', () => {
  it('no key, a damaged key and somebody else\'s key open no protected route and change nothing', async () => {
    const s = await up(demoService().service);
    const mine = await begin(s);
    const other = await begin(s);
    const before = (await s.call('GET', `${P}/session`, { token: mine.token })).body;
    const flipped = (mine.token[0] === 'A' ? 'B' : 'A') + mine.token.slice(1);
    const wrong: Record<string, Record<string, string>> = {
      none: {},
      empty: { authorization: 'Bearer ' },
      flipped: { authorization: `Bearer ${flipped}` },
      short: { authorization: `Bearer ${mine.token.slice(0, -1)}` },
      long: { authorization: `Bearer ${mine.token}A` },
      hash: { authorization: `Bearer ${hashToken(mine.token)}` },
      scheme: { authorization: `Basic ${mine.token}` },
      cookie: { cookie: `token=${mine.token}` },
      custom: { 'x-token': mine.token },
      two: { authorization: `Bearer ${flipped}, Bearer ${mine.token}` },
    };
    for (const [name, headers] of Object.entries(wrong)) {
      for (const [m, path] of PROTECTED) {
        const r = await s.call(m, `${P}${path}`, { headers, ...bodyFor(m, path, mine.question) });
        expect([r.status, r.body.error.code], `${name}: ${m} ${path}`).toEqual([401, 'SESSION_NOT_FOUND']);
      }
    }
    // The other person's valid key works on their own session only.
    await s.call('POST', `${P}/session/answers`, { token: other.token, body: answerFor(other.question) });
    await s.call('POST', `${P}/session/finish`, { token: other.token, body: {} });
    expect((await s.call('DELETE', `${P}/session`, { token: other.token })).status).toBe(204);
    expect((await s.call('GET', `${P}/session`, { token: mine.token })).body).toEqual(before);
  });

  it('are different every time, and never appear in the logs or in a later reply', async () => {
    const s = await up(demoService().service);
    const started = await Promise.all(Array.from({ length: 20 }, () => begin(s)));
    expect(new Set(started.map((x) => x.token)).size).toBe(20);
    const { token, question } = started[0]!;
    const later = [
      await s.call('GET', `${P}/session`, { token }),
      await s.call('POST', `${P}/session/answers`, { token, body: answerFor(question) }),
      await s.call('POST', `${P}/session/finish`, { token, body: {} }),
      await s.call('GET', `${P}/session/result`, { token }),
    ];
    for (const r of later) {
      expect(r.status).toBe(200);
      expect(r.text).not.toContain(token);
      expect(r.text).not.toContain(hashToken(token));
    }
    expect(JSON.stringify(s.logs)).not.toContain(token);
  });
});

describe('hostile answers', () => {
  it('each is refused with its own code, and nothing is recorded', async () => {
    const { service, store } = demoService();
    const s = await up(service);
    const { token, question: q } = await begin(s);
    const good = { position: 0, itemId: q.itemId, status: 'answered', value: q.options[0]!.value };
    const otherItem = MODEL.items.find((i) => i.id !== q.itemId)!.id;
    const before = JSON.stringify(store.findByTokenHash(hashToken(token)));
    const cases: [string, Parameters<TestServer['call']>[2], number, string][] = [
      ['foreign origin', { body: good, headers: { origin: 'https://attacker.example' } }, 403, 'FORBIDDEN_ORIGIN'],
      ['plain text', { body: good, headers: { 'content-type': 'text/plain' } }, 415, 'UNSUPPORTED_MEDIA_TYPE'],
      ['form', { raw: 'position=0', headers: { 'content-type': 'application/x-www-form-urlencoded' } }, 415, 'UNSUPPORTED_MEDIA_TYPE'],
      ['unknown character set', { body: good, headers: { 'content-type': 'application/json; charset=nonsense' } }, 400, 'INVALID_REQUEST'],
      ['damaged compression', { body: good, headers: { 'content-encoding': 'gzip' } }, 400, 'INVALID_REQUEST'],
      ['unfinished JSON', { raw: '{"position":0' }, 400, 'INVALID_REQUEST'],
      ['array', { raw: JSON.stringify([good]) }, 400, 'INVALID_REQUEST'],
      ['null', { raw: 'null' }, 400, 'INVALID_REQUEST'],
      ['too large', { body: { ...good, value: 'x'.repeat(5000) } }, 413, 'TOO_LARGE'],
      ...['score', 'band', 'career', 'weight', 'state', '__proto__'].map((f): (typeof cases)[number] => [`extra field ${f}`, { raw: JSON.stringify(good).replace('}', `,"${f}":1}`) }, 400, 'INVALID_REQUEST']),
      ...[-1, 0.5, 50, '0', null, 1e99].map((position): (typeof cases)[number] => [`position ${position}`, { body: { ...good, position } }, 400, 'INVALID_REQUEST']),
      ...['0', '6', '01', '1.0', ' 1', '-1', 'NaN', '', '<b>1</b>', "1'; DROP TABLE answer;--", 1, true, null, ['1'], q.options[0]!.label].map((value): (typeof cases)[number] => [`value ${JSON.stringify(value)}`, { body: { ...good, value } }, 400, 'INVALID_REQUEST']),
      ...['approved', 'ANSWERED', '', null].map((status): (typeof cases)[number] => [`status ${status}`, { body: { ...good, status } }, 400, 'INVALID_REQUEST']),
      ['skip that carries a value', { body: { ...good, status: 'skipped' } }, 400, 'INVALID_REQUEST'],
      ['item id with a path', { body: { ...good, itemId: '../../data' } }, 400, 'INVALID_REQUEST'],
      ['another question', { body: { ...good, itemId: otherItem } }, 409, 'OUT_OF_ORDER'],
      ['a later position', { body: { ...good, position: 1 } }, 409, 'OUT_OF_ORDER'],
      ['the last position', { body: { ...good, position: 49 } }, 409, 'OUT_OF_ORDER'],
    ];
    for (const [name, options, status, code] of cases) {
      const r = await s.call('POST', `${P}/session/answers`, { token, ...options });
      expect([r.status, r.body?.error?.code], name).toEqual([status, code]);
      expect(Object.keys(r.body), name).toEqual(['error']);
      expect(r.text, name).not.toMatch(/node_modules|\.ts:\d|SyntaxError|SQLITE/);
      expect(JSON.stringify(store.findByTokenHash(hashToken(token))), name).toBe(before);
    }
    // The same request, unspoiled, is accepted: the refusals above were not caused by something else.
    expect((await s.call('POST', `${P}/session/answers`, { token, body: good })).body).toMatchObject({ duplicate: false, session: { answered: 1 } });
    const changed = await s.call('POST', `${P}/session/answers`, { token, body: { ...good, value: q.options[1]!.value } });
    expect([changed.status, changed.body.error.code]).toEqual([409, 'ANSWER_CONFLICT']);
    expect(store.findByTokenHash(hashToken(token))!.answers).toHaveLength(1);
  });

  it('compressed bodies: a cut-off one is refused, and one that unpacks to a megabyte is stopped by the size limit', async () => {
    const s = await up(demoService().service);
    const { token, question } = await begin(s);
    const post = async (body: Buffer): Promise<[number, string | undefined]> => {
      const r = await fetch(`http://127.0.0.1:${s.port}${P}/session/answers`, { method: 'POST', body: new Uint8Array(body), headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json', 'content-encoding': 'gzip' } });
      return [r.status, ((await r.json()) as { error?: { code: string } }).error?.code];
    };
    const good = gzipSync(JSON.stringify(answerFor(question)));
    expect(await post(good.subarray(0, good.length - 9))).toEqual([400, 'INVALID_REQUEST']);
    expect(await post(gzipSync(JSON.stringify({ value: 'x'.repeat(1_000_000) })))).toEqual([413, 'TOO_LARGE']);
    expect(s.logs.filter((e) => e.fault !== undefined)).toEqual([]);
    expect(await post(good)).toEqual([200, undefined]);
  });

  it('a finished session takes no further answer', async () => {
    const { service, store } = demoService();
    const s = await up(service);
    const { token, question } = await begin(s);
    expect((await s.call('POST', `${P}/session/finish`, { token, body: {} })).body.state).toBe('stopped_early');
    const r = await s.call('POST', `${P}/session/answers`, { token, body: answerFor(question) });
    expect([r.status, r.body.error.code]).toEqual([409, 'SESSION_FINISHED']);
    expect(store.findByTokenHash(hashToken(token))!.answers).toEqual([]);
  });
});

describe('files', () => {
  it('only the built web app is served: nothing above it, beside it or hidden in it', async () => {
    const root = temp();
    const web = join(root, 'web');
    mkdirSync(web);
    writeFileSync(join(web, 'index.html'), '<p>app</p>');
    writeFileSync(join(web, '.env'), 'PRIVATE-MARKER');
    writeFileSync(join(root, 'secret.txt'), 'PRIVATE-MARKER');
    const s = await up(demoService().service, { webRoot: web });
    expect(await rawGet(s.port, '/')).toEqual({ status: 200, text: '<p>app</p>' });
    for (const path of ['/.env', '/%2eenv', '/../secret.txt', '/%2e%2e/secret.txt', '/..%2fsecret.txt', '/..%5csecret.txt', '/..\\secret.txt', '/%252e%252e/secret.txt', '/x/../../secret.txt', '/secret.txt', '/index.html%00.txt', '/package.json', '/src/v2/content/sampleQuestionBank.ts', '/data/questions.json', '/.git/config']) {
      const r = await rawGet(s.port, path);
      expect(r.status, path).toBeGreaterThanOrEqual(400);
      expect(r.status, path).toBeLessThan(500);
      expect(r.text, path).not.toMatch(/PRIVATE-MARKER|devtrack-security|node_modules/);
    }
  });
});

describe('data integrity', () => {
  it('sessions answered at the same time each keep exactly their own answers and result', async () => {
    const { service, store } = demoService();
    const s = await up(service);
    const first: Pick = (q) => ({ status: 'answered', value: q.options[0]!.value });
    const skip: Pick = () => ({ status: 'skipped' });
    const run = async (pick: Pick): Promise<{ token: string; sent: string[]; result: string }> => {
      const { token, question } = await begin(s);
      const sent: string[] = [];
      for (let q: QuestionView | null = question; q !== null; ) {
        const body = answerFor(q, pick);
        sent.push(`${body.itemId}=${body.status === 'answered' ? body.value : body.status}`);
        q = (await s.call('POST', `${P}/session/answers`, { token, body })).body.session.question;
      }
      return { token, sent, result: (await s.call('GET', `${P}/session/result`, { token })).text };
    };
    // Closing questions (learning, experience) are listed one by one in a result, not in its skip count.
    const closing = new Set([...MODEL.learningItems, ...MODEL.experienceItems].map((i) => i.id));
    const runs = await Promise.all([varied, first, skip, varied].map(run));
    for (const { token, sent, result } of runs) {
      const row = store.findByTokenHash(hashToken(token))!;
      expect(row.answers.map((a) => `${a.itemId}=${a.status !== 'answered' ? a.status : 'category' in a ? a.category : a.optionId}`)).toEqual(sent);
      expect(JSON.parse(result)).toMatchObject({ ended: 'completed', questionsSeen: sent.length, skipped: sent.filter((x) => x.endsWith('=skipped') && !closing.has(x.split('=')[0]!)).length });
    }
    await s.call('DELETE', `${P}/session`, { token: runs[0]!.token });
    for (const { token, result } of runs.slice(1)) expect((await s.call('GET', `${P}/session/result`, { token })).text).toBe(result);
  });

  it('a session file never holds the key, and deleted answers are gone from the file itself', () => {
    const folder = temp();
    const file = join(folder, 's.db');
    const store = new SqliteSessionStore(file);
    const { service } = demoService({ store });
    const { token } = service.createSession(START as { acknowledged: true });
    runToEnd(service, token);
    const items = store.findByTokenHash(hashToken(token))!.answers.map((a) => a.itemId);
    const holds = (text: string): boolean => readFileSync(file).includes(text);
    expect(holds(token)).toBe(false);
    expect(items.every(holds)).toBe(true);
    service.deleteSession(token);
    expect(items.filter(holds)).toEqual([]);
    expect(holds(hashToken(token))).toBe(false);
    store.close();
    expect(readdirSync(folder)).toEqual(['s.db']);
  });

  it('a damaged file is refused and left as it is', () => {
    const file = join(temp(), 's.db');
    new SqliteSessionStore(file).close();
    const damaged = Buffer.concat([Buffer.from('not a database  '), readFileSync(file).subarray(16)]);
    writeFileSync(file, damaged);
    expect(() => new SqliteSessionStore(file)).toThrow();
    expect(readFileSync(file).equals(damaged)).toBe(true);
    expect(existsSync(`${file}-journal`)).toBe(false);
  });

  it('KNOWN RISK, pinned: restoring an older copy brings a withdrawn session back', () => {
    const folder = temp();
    const file = join(folder, 's.db');
    const copy = join(folder, 'backup.db');
    const store = new SqliteSessionStore(file);
    const { service } = demoService({ store });
    const { token } = service.createSession(START as { acknowledged: true });
    copyFileSync(file, copy);
    service.deleteSession(token);
    store.close();
    // Whoever restores a copy must delete withdrawn sessions again (docs/v2/M28/M28_RETENTION_AND_DELETION.md).
    const restored = new SqliteSessionStore(copy);
    expect(restored.findByTokenHash(hashToken(token))).toBeDefined();
    expect(demoService({ store: restored }).service.getSession(token).answered).toBe(0);
    restored.close();
  });
});
