/**
 * DevTrack V2 — local web server entry point (mega missions 27-30).
 *
 *   node src/v2/cli/server.ts             STUDENT release mode, the default. Every session is refused today:
 *                                         no question is expert-reviewed, no Policy B approval exists and no
 *                                         consent text is approved. The page explains this.
 *   node src/v2/cli/server.ts --dev-demo  DEVELOPMENT demonstration: DRAFT questions, each labelled. Never for
 *                                         real students.
 *   --port <1024-65535>    default 4310
 *   --db <file>            DEVELOPMENT ONLY (needs --dev-demo): keep demonstration sessions in a SQLite file, so
 *                          a restart can be tested. Without it, sessions live in memory and end with the program.
 *                          The file must be a plain file outside the project folder, not on a network place.
 *
 * It listens on 127.0.0.1 only; there is no option to change that, so neither mode can be published by a
 * flag. Development mode comes from the command line alone: no environment variable or setting enables it.
 */
import { existsSync, realpathSync } from 'node:fs';
import type { Server } from 'node:http';
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildItemModel } from '../adaptive/items.ts';
import { devDraftPolicy, studentPolicy } from '../adaptive/policy.ts';
import { validateQuestionBank } from '../config/questionBankValidator.ts';
import { createCareerConfig } from '../content/careerConfig.ts';
import { createSampleQuestionBank } from '../content/sampleQuestionBank.ts';
import { AssessmentService } from '../server/assessmentService.ts';
import { createHttpApp, faultOf, type LogEntry } from '../server/httpApp.ts';
import { MemorySessionStore, type SessionStore } from '../server/sessionStore.ts';

export const HOST = '127.0.0.1';
export const DEFAULT_PORT = 4310;

export interface ServerArguments {
  readonly devDemo: boolean;
  readonly port: number;
  readonly db: string | undefined;
}

const USAGE = 'Usage: node src/v2/cli/server.ts [--dev-demo] [--port <1024-65535>] [--db <file> (needs --dev-demo)]';

export function parseServerArguments(argv: readonly string[]): ServerArguments | string {
  let devDemo = false;
  let port = DEFAULT_PORT;
  let db: string | undefined;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]!;
    const value = argv[i + 1];
    if (arg === '--dev-demo') devDemo = true;
    else if (arg === '--port' && value !== undefined && /^\d{4,5}$/.test(value) && Number(value) >= 1024 && Number(value) <= 65535) {
      port = Number(value);
      i += 1;
    } else if (arg === '--db' && value !== undefined && value !== '' && !value.startsWith('--')) {
      db = value;
      i += 1;
    } else return `Unknown or incomplete argument "${arg}". ${USAGE}`;
  }
  if (db !== undefined && !devDemo) return `--db is available only in the development demonstration (add --dev-demo). Where student data may be stored is not decided. ${USAGE}`;
  return { devDemo, port, db };
}

export function createService(devDemo: boolean, store: SessionStore, onFault?: (error: unknown) => void): AssessmentService {
  const built = buildItemModel(createCareerConfig(), createSampleQuestionBank());
  if (!built.ok) throw new Error(built.message);
  const bank = validateQuestionBank(createSampleQuestionBank(), built.model.config);
  if (!bank.ok) throw new Error('The question bank is not valid.');
  return new AssessmentService({ model: built.model, bank: bank.bank, policy: devDemo ? devDraftPolicy() : studentPolicy(), store, ...(onFault !== undefined ? { onFault } : {}) });
}

export const allowedHosts = (port: number): readonly string[] => [`127.0.0.1:${port}`, `localhost:${port}`];

const PROJECT = join(fileURLToPath(new URL('.', import.meta.url)), '..', '..', '..');
const WEB_ROOT = join(PROJECT, 'dist-v2');

/** Links and short names resolved, as far as the place exists. */
function real(path: string): string {
  try {
    return realpathSync.native(path);
  } catch {
    return dirname(path) === path ? path : join(real(dirname(path)), basename(path));
  }
}

/**
 * Why a session file may not be kept at `path` (undefined when it may). Answers do not belong in the project folder,
 * where they could be committed or handed out with it, nor on another computer. A drive letter that stands for a
 * network place is not recognised.
 */
export function databasePathProblem(path: string): string | undefined {
  // SQLite would also accept "file:" addresses with options, and Windows a hidden part of a file ("a.txt:x").
  if (/^[\\/]{2}/.test(path) || path.replace(/^[A-Za-z]:(?=[\\/])/, '').includes(':') || path.includes('\0')) return '--db must be a plain file on this computer (no network place, address or colon).';
  const from = relative(real(PROJECT), real(resolve(path)));
  if (from === '' || (!from.startsWith('..') && !isAbsolute(from))) return '--db must not be inside the project folder. Choose a folder of your own that other people cannot open.';
  return undefined;
}

/** One line for the operator. The message is left out: it could name a file. */
const tell = (what: string, error: unknown): void => void process.stderr.write(`${what} (${faultOf(error)}).\n`);

export async function start(args: ServerArguments, log?: (e: LogEntry) => void): Promise<{ readonly server: Server; readonly close: () => Promise<void> }> {
  const problem = args.db === undefined ? undefined : databasePathProblem(args.db);
  if (problem !== undefined) throw new Error(problem);
  // Loaded only when asked for, so the default server never opens a file.
  const store: SessionStore = args.db === undefined ? new MemorySessionStore() : new (await import('../server/sqliteStore.ts')).SqliteSessionStore(args.db);
  try {
    return await listen(args, store, log);
  } catch (error) {
    // Nothing runs, so the file must not stay open.
    store.close();
    throw error;
  }
}

async function listen(args: ServerArguments, store: SessionStore, log?: (e: LogEntry) => void): Promise<{ readonly server: Server; readonly close: () => Promise<void> }> {
  const service = createService(args.devDemo, store, (error) => tell('An event could not be noted, or a removal has to wait', error));
  service.purgeExpired();
  const app = createHttpApp({ service, allowedHosts: allowedHosts(args.port), ...(existsSync(join(WEB_ROOT, 'index.html')) ? { webRoot: WEB_ROOT } : {}), ...(log !== undefined ? { log } : {}) });
  const server = await new Promise<Server>((resolve, reject) => {
    const s = app.listen(args.port, HOST, () => resolve(s));
    s.once('error', reject);
  });
  server.requestTimeout = 15_000;
  server.headersTimeout = 10_000;
  const timer = setInterval(() => {
    try {
      service.purgeExpired();
    } catch (error) {
      // A file that is locked or full for a moment must not end the server for everyone.
      tell('Expired sessions could not be removed; this is tried again every minute', error);
    }
  }, 60_000);
  timer.unref();
  return {
    server,
    close: async () => {
      clearInterval(timer);
      await new Promise<void>((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      });
      store.close();
    },
  };
}

export async function main(argv: readonly string[]): Promise<number> {
  const args = parseServerArguments(argv);
  if (typeof args === 'string') {
    process.stderr.write(`${args}\n`);
    return 2;
  }
  // When the window or program that reads the log is gone, writing fails. People in a session must not lose the server for that.
  let logLost = false;
  process.stderr.on('error', () => undefined);
  process.stdout.on('error', (error) => {
    if (!logLost) tell('The log can no longer be written; the server goes on', error);
    logLost = true;
  });
  const running = await start(args, (e) => process.stdout.write(`${JSON.stringify(e)}\n`));
  process.stdout.write(args.devDemo
    ? 'Mode: DEVELOPMENT DEMONSTRATION (draft questions). Not for use with real students.\n'
    : 'Mode: STUDENT RELEASE. No question is approved for students, so the page explains that DevTrack is not open yet.\n');
  process.stdout.write(`${existsSync(join(WEB_ROOT, 'index.html')) ? 'Open' : 'Web app not built (see docs/v2/M30/M30_OPERATIONS_GUIDE.md); API only at'} http://${HOST}:${args.port}/  -  press Ctrl+C to stop.\n`);
  await new Promise<void>((resolve) => {
    process.once('SIGINT', () => resolve());
    process.once('SIGTERM', () => resolve());
  });
  await running.close();
  return 0;
}

const invokedPath = process.argv[1]?.replace(/\\/g, '/') ?? '';
if (invokedPath.endsWith('/src/v2/cli/server.ts')) {
  main(process.argv.slice(2)).then(
    (code) => {
      process.exitCode = code;
    },
    (error: unknown) => {
      process.stderr.write(`The server could not start: ${error instanceof Error ? error.message : String(error)}\n`);
      process.exitCode = 1;
    }
  );
}
