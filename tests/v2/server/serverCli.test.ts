/** Mega missions 27-30: the server program itself. Student mode is the default and refuses every session. */
import { spawn, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DEFAULT_PORT, HOST, parseServerArguments, start } from '../../../src/v2/cli/server.ts';

const ROOT = join(__dirname, '..', '..', '..');
const run = (...args: string[]) => spawnSync(process.execPath, ['src/v2/cli/server.ts', ...args], { cwd: ROOT, encoding: 'utf8', timeout: 20_000 });
let nextPort = 20_000 + (process.pid % 20_000);

describe('arguments', () => {
  it('defaults to student mode, in memory', () => {
    expect(parseServerArguments([])).toEqual({ devDemo: false, port: DEFAULT_PORT, db: undefined });
    expect(parseServerArguments(['--dev-demo', '--port', '5000'])).toEqual({ devDemo: true, port: 5000, db: undefined });
  });

  it('only the exact switch opens the demonstration: near misses stop the program (M45)', () => {
    for (const bad of [['--dev-demo=true'], ['--dev-demo=false'], ['--DEV-DEMO'], ['--devdemo'], ['-dev-demo'], ['--dev_demo'], ['--dev-demo '], ['--', '--dev-demo'], ['--port', '--dev-demo'], ['--release', 'development'], ['--config', 'x.json'], ['']]) {
      expect(typeof parseServerArguments(bad), JSON.stringify(bad)).toBe('string');
    }
  });

  it('a session file needs the demonstration; bad arguments stop the program before it listens', () => {
    expect(parseServerArguments(['--db', 'x.sqlite'])).toMatch(/only in the development demonstration/);
    for (const bad of [['--port'], ['--port', '80'], ['--port', '70000'], ['--port', '5000x'], ['--host', '0.0.0.0'], ['--db'], ['demo']]) expect(typeof parseServerArguments(bad), bad.join(' ')).toBe('string');
    const r = run('--db', 'x.sqlite');
    expect([r.status, r.stdout]).toEqual([2, '']);
  });
});

describe('the running program', () => {
  it('settings from outside do not open the demonstration, change the address or open student access (M45)', async () => {
    const port = (nextPort += 1);
    const env = {
      ...process.env, NODE_ENV: 'development', DEV_DEMO: '1', DEVTRACK_DEV_DEMO: 'true', DEVTRACK_MODE: 'demonstration', RELEASE: 'development', STUDENT_ACCESS: 'true', RELEASED_BANK_HASH: 'x',
      APPROVED_CONSENT: '{"version":"v","statements":["x"]}', npm_config_dev_demo: 'true', HOST: '0.0.0.0', PORT: '1', VITEST: 'true',
    };
    const child = spawn(process.execPath, ['src/v2/cli/server.ts', '--port', String(port)], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'ignore'] });
    try {
      let out = '';
      await new Promise<void>((resolve, reject) => {
        child.stdout.on('data', (d) => { out += String(d); if (out.includes('Ctrl+C')) resolve(); });
        child.once('exit', () => reject(new Error('the server ended')));
      });
      expect(out).toContain('Mode: STUDENT RELEASE');
      expect(out).toContain(`http://127.0.0.1:${port}/`);
      for (const body of ['{"acknowledged":true}', '{"acknowledged":true,"consentVersion":"v"}']) {
        const r = await fetch(`http://${HOST}:${port}/api/v2/sessions`, { method: 'POST', headers: { 'content-type': 'application/json' }, body });
        expect([r.status, ((await r.json()) as { error: { code: string } }).error.code]).toEqual([403, 'RELEASE_BLOCKED']);
      }
    } finally {
      child.kill();
    }
  });

  it('listens on the loopback address only, in either mode, and stops cleanly', async () => {
    for (const devDemo of [false, true]) {
      const port = (nextPort += 1);
      const running = await start({ devDemo, port, db: undefined });
      expect((running.server.address() as AddressInfo).address).toBe('127.0.0.1');
      const r = await fetch(`http://${HOST}:${port}/api/v2/sessions`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"acknowledged":true}' });
      expect(r.status).toBe(devDemo ? 201 : 403);
      await running.close();
      await expect(fetch(`http://${HOST}:${port}/api/v2/health`)).rejects.toThrow();
    }
  });

  it('no environment variable or configuration file can turn development mode on', () => {
    for (const f of ['cli/server.ts', 'server/httpApp.ts', 'server/assessmentService.ts', 'server/sqliteStore.ts']) expect(readFileSync(join(ROOT, 'src', 'v2', f), 'utf8')).not.toMatch(/process\.env|dotenv/);
  });
});
