/** Shared helpers for the server tests. All sessions here are SYNTHETIC. */
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { buildItemModel } from '../../../src/v2/adaptive/items.ts';
import { devDraftPolicy, studentPolicy } from '../../../src/v2/adaptive/policy.ts';
import { validateQuestionBank } from '../../../src/v2/config/questionBankValidator.ts';
import { createCareerConfig } from '../../../src/v2/content/careerConfig.ts';
import { createSampleQuestionBank } from '../../../src/v2/content/sampleQuestionBank.ts';
import { AssessmentService, DEFAULT_LIMITS, ServiceError, type ServiceOptions } from '../../../src/v2/server/assessmentService.ts';
import type { AnswerRequest, ApiErrorCode, QuestionView, SessionView } from '../../../src/v2/server/contracts.ts';
import { createHttpApp, type HttpAppOptions, type LogEntry } from '../../../src/v2/server/httpApp.ts';
import { MemorySessionStore } from '../../../src/v2/server/sessionStore.ts';

const built = buildItemModel(createCareerConfig(), createSampleQuestionBank());
if (!built.ok) throw new Error(built.message);
export const MODEL = built.model;
const validated = validateQuestionBank(createSampleQuestionBank(), MODEL.config);
if (!validated.ok) throw new Error('the sample bank should be valid');
export const BANK = validated.bank;

export class Clock {
  t = Date.UTC(2026, 11, 25);
  now = (): number => this.t;
}

export function demoService(over: Partial<ServiceOptions> = {}): { service: AssessmentService; store: ServiceOptions['store']; clock: Clock } {
  const clock = new Clock();
  const store = over.store ?? new MemorySessionStore();
  return { service: new AssessmentService({ model: MODEL, bank: BANK, policy: devDraftPolicy(), store, now: clock.now, ...over }), store, clock };
}
export function studentService(over: Partial<ServiceOptions> = {}): AssessmentService {
  return new AssessmentService({ model: MODEL, bank: BANK, policy: studentPolicy(), store: new MemorySessionStore(), limits: DEFAULT_LIMITS, ...over });
}

export type Pick = (q: QuestionView) => Omit<Extract<AnswerRequest, { status: 'answered' }>, 'position' | 'itemId'> | { status: 'skipped' } | { status: 'not_tried_yet' };
export const lastOption: Pick = (q) => ({ status: 'answered', value: q.options.at(-1)!.value });
/** A varied, repeatable answer pattern. */
export const varied: Pick = (q) => ({ status: 'answered', value: q.options[(q.itemId.length * 7 + q.position) % q.options.length]!.value });

export function answerFor(q: QuestionView, pick: Pick = lastOption): AnswerRequest {
  return { position: q.position, itemId: q.itemId, ...pick(q) } as AnswerRequest;
}

export function runToEnd(service: AssessmentService, token: string, pick: Pick = varied): SessionView {
  let s = service.getSession(token);
  while (s.question !== null) s = service.submitAnswer(token, answerFor(s.question, pick)).session;
  return s;
}

export function codeOf(work: () => unknown): ApiErrorCode | 'no error' {
  try {
    work();
  } catch (error) {
    if (error instanceof ServiceError) return error.code;
    throw error;
  }
  return 'no error';
}

export interface TestServer {
  readonly port: number;
  readonly logs: LogEntry[];
  readonly call: (method: string, path: string, options?: { body?: unknown; raw?: string; token?: string; headers?: Record<string, string> }) => Promise<{ status: number; body: any; headers: Headers; text: string }>;
  readonly close: () => Promise<void>;
}

/** A real HTTP server on a free loopback port. */
export async function serve(service: AssessmentService, over: Partial<HttpAppOptions> = {}): Promise<TestServer> {
  const server: Server = createServer();
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const port = (server.address() as AddressInfo).port;
  const logs: LogEntry[] = [];
  server.on('request', createHttpApp({ service, allowedHosts: [`127.0.0.1:${port}`], log: (e) => logs.push(e), rate: { perMinute: 100_000, newSessionsPerMinute: 100_000 }, ...over }));
  return {
    port,
    logs,
    call: async (method, path, options = {}) => {
      const body = options.raw ?? (options.body === undefined ? undefined : JSON.stringify(options.body));
      const res = await fetch(`http://127.0.0.1:${port}${path}`, {
        method,
        headers: { ...(method === 'POST' ? { 'content-type': 'application/json' } : {}), ...(options.token !== undefined ? { authorization: `Bearer ${options.token}` } : {}), ...options.headers },
        ...(body !== undefined ? { body } : {}),
      });
      const text = await res.text();
      let parsed: any = null;
      try {
        parsed = JSON.parse(text);
      } catch {
        // not JSON
      }
      return { status: res.status, body: parsed, headers: res.headers, text };
    },
    close: () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      }),
  };
}
