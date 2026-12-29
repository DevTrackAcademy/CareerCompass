/**
 * DevTrack V2 — real-browser journey check (mega missions 26 and 29). Run by hand; not part of `vitest run`.
 *
 *   node node_modules/vite/bin/vite.js build --config vite.v2.config.ts
 *   node tests/v2/web/browserJourney.mjs <screenshot-folder>
 *
 * Drives an installed Edge or Chrome over the DevTools protocol (no extra package), against the development
 * demonstration server on a free port, with a throw-away browser profile. Every answer is SYNTHETIC.
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const OUT = process.argv[2];
if (OUT === undefined) throw new Error('Name a folder for the screenshots.');
mkdirSync(OUT, { recursive: true });
const BROWSER = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(existsSync);
if (BROWSER === undefined) throw new Error('No Edge or Chrome was found.');

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok: Boolean(ok), detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail === '' ? '' : `  (${detail})`}`);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const freePort = () => new Promise((resolve) => { const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)); }); });
const until = async (what, work, ms = 10_000) => {
  const end = Date.now() + ms;
  for (;;) {
    const v = await Promise.resolve().then(work).catch(() => undefined);
    if (v) return v;
    if (Date.now() > end) throw new Error(`Timed out waiting for: ${what}`);
    await sleep(25);
  }
};
function startServer(port, ...flags) {
  const child = spawn(process.execPath, ['src/v2/cli/server.ts', '--port', String(port), ...flags], { cwd: ROOT, stdio: 'ignore' });
  return { child, ready: until('the server', async () => (await fetch(`http://127.0.0.1:${port}/api/v2/health`)).ok) };
}

const stop = [];
const profiles = [];
/** Each section gets its own browser, so sections can run side by side without hiding each other's page. */
async function launch() {
  const profile = mkdtempSync(join(tmpdir(), 'devtrack-browser-'));
  const debugPort = await freePort();
  const browser = spawn(BROWSER, ['--headless=new', `--remote-debugging-port=${debugPort}`, `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-sync', '--disable-background-networking', 'about:blank'], { stdio: 'ignore' });
  stop.push(() => browser.kill());
  profiles.push(profile);
  return debugPort;
}

class Page {
  static async open(debugPort, url, { width = 1280, height = 900, reducedMotion = false, dark = false } = {}) {
    const target = await until('the browser', async () => (await fetch(`http://127.0.0.1:${debugPort}/json/new?about:blank`, { method: 'PUT' })).json());
    const page = new Page();
    page.debugPort = debugPort;
    page.id = 0;
    page.waiting = new Map();
    page.problems = [];
    page.targetId = target.id;
    page.socket = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve) => page.socket.addEventListener('open', resolve));
    page.socket.addEventListener('message', ({ data }) => {
      const m = JSON.parse(data);
      if (m.id !== undefined) {
        const w = page.waiting.get(m.id);
        page.waiting.delete(m.id);
        if (m.error) w.reject(new Error(m.error.message));
        else w.resolve(m.result);
      } else if (m.method === 'Runtime.exceptionThrown') page.problems.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
      else if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') page.problems.push(m.params.entry.text);
    });
    await Promise.all(['Page.enable', 'Runtime.enable', 'Log.enable', 'Accessibility.enable', 'Performance.enable'].map((x) => page.send(x)));
    await page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 600 });
    await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: reducedMotion ? 'reduce' : 'no-preference' }, { name: 'prefers-color-scheme', value: dark ? 'dark' : 'light' }] });
    page.width = width;
    await page.send('Page.navigate', { url });
    return page;
  }
  send(method, params = {}) {
    this.id += 1;
    const id = this.id;
    this.socket.send(JSON.stringify({ id, method, params }));
    return new Promise((resolve, reject) => this.waiting.set(id, { resolve, reject }));
  }
  async eval(expression) {
    const r = await this.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  }
  heading = () => this.eval(`document.querySelectorAll('main h1').length === 1 ? document.querySelector('main h1').textContent : ''`);
  waitHeading = (text) => until(`heading "${text}" (now "${''}")`, async () => ((await this.heading()) ?? '').includes(text));
  click = (text) => until(`button "${text}"`, () => this.eval(`(() => { const b = [...document.querySelectorAll('dialog[open] button, main button, header button')].find((x) => x.textContent.trim() === ${JSON.stringify(text)} && x.getAttribute('aria-disabled') !== 'true'); if (!b) return false; b.click(); return true; })()`));
  async key(key, code = key, vk = 0, text) {
    for (const type of ['keyDown', 'keyUp']) await this.send('Input.dispatchKeyEvent', { type, key, code, windowsVirtualKeyCode: vk, ...(type === 'keyDown' && text !== undefined ? { text } : {}) });
  }
  tab = () => this.key('Tab', 'Tab', 9);
  enter = () => this.key('Enter', 'Enter', 13, '\r');
  space = () => this.key(' ', 'Space', 32, ' ');
  async shot(name) {
    await sleep(350);
    const { cssContentSize } = await this.send('Page.getLayoutMetrics');
    const { data } = await this.send('Page.captureScreenshot', { captureBeyondViewport: true, clip: { x: 0, y: 0, width: this.width, height: Math.min(cssContentSize.height, 2600), scale: 1 } });
    writeFileSync(join(OUT, `${name}.png`), Buffer.from(data, 'base64'));
  }
  async close() {
    this.socket.close();
    await fetch(`http://127.0.0.1:${this.debugPort}/json/close/${this.targetId}`);
  }
}

/** Layout and semantic checks that apply to every screen. */
async function audit(page, name) {
  const r = await page.eval(`(() => {
    const seen = (e) => { const b = e.getBoundingClientRect(); return b.width > 0 && b.height > 0 && getComputedStyle(e).visibility !== 'hidden'; };
    const controls = [...document.querySelectorAll('button, summary, .dt-option, .dt-check')].filter(seen);
    const ids = [...document.querySelectorAll('[id]')].map((e) => e.id);
    const refs = [...document.querySelectorAll('[aria-labelledby], [aria-describedby]')].flatMap((e) => (e.getAttribute('aria-labelledby') ?? e.getAttribute('aria-describedby')).split(' '));
    return {
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      small: controls.filter((e) => { const b = e.getBoundingClientRect(); return b.width < 24 || b.height < 24; }).map((e) => e.textContent.slice(0, 40)),
      duplicateIds: ids.filter((x, i) => ids.indexOf(x) !== i),
      brokenRefs: refs.filter((x) => !document.getElementById(x)),
      focus: document.activeElement?.tagName, title: document.title, lang: document.documentElement.lang,
      landmarks: ['header', 'main'].every((t) => document.querySelectorAll(t).length === 1),
    };
  })()`);
  const { nodes } = await page.send('Accessibility.getFullAXTree');
  const unnamed = nodes.filter((n) => !n.ignored && ['button', 'radio', 'checkbox', 'radiogroup', 'dialog', 'heading', 'link'].includes(n.role?.value) && !(n.name?.value ?? '').trim());
  const bad = [r.overflow > 0 && `scrolls sideways by ${r.overflow}px`, r.small.length && `small controls: ${r.small}`, r.duplicateIds.length && `duplicate ids: ${r.duplicateIds}`, r.brokenRefs.length && `broken references: ${r.brokenRefs}`, unnamed.length && `${unnamed.length} unnamed controls`, !r.landmarks && 'landmarks', r.lang !== 'en' && 'language', !/DevTrack$/.test(r.title) && `title ${r.title}`].filter(Boolean);
  check(`${name}: layout and semantics`, bad.length === 0, bad.join('; '));
}

async function beforeSteps(page, shots) {
  await page.waitHeading('What kind of technology work');
  if (shots) await page.shot(`${shots}-1-welcome`);
  await audit(page, `${shots ?? 'run'} welcome`);
  await page.click('See how it works');
  for (const [i, h] of ['How it works', 'What the summary can tell you', 'Your privacy'].entries()) {
    await page.waitHeading(h);
    await audit(page, `${shots ?? 'run'} ${h}`);
    if (shots) await page.shot(`${shots}-2-before-${i + 1}`);
    await page.click(i === 2 ? 'Start the questions' : 'Next');
  }
  await page.waitHeading('Your interests');
}
/** Answers questions until `stopAfter` answers or the end; choose(text, count) gives an option index, 'skip' or 'untried'. */
async function answer(page, choose, stopAfter = 60) {
  let n = 0;
  const latencies = [];
  while (n < stopAfter) {
    const h = await until('a settled screen', async () => {
      const x = await page.heading();
      return x === '' || x === page.last ? undefined : x;
    });
    if (/That’s everything/.test(h)) break;
    page.last = h;
    if (!h.startsWith('Question ')) { await page.click('Continue'); continue; }
    const c = choose(h, n);
    const t = performance.now();
    if (c === 'skip') await page.click('Skip this question');
    else {
      await page.eval(`(() => { const o = [...document.querySelectorAll('main input[type=radio]')]; (${c === 'untried'} ? o.at(-1) : o[Math.min(${Number(c) || 0}, 4, o.length - 1)]).click(); })()`);
      await page.click('Next');
    }
    await until('the next screen', async () => { const x = await page.heading(); return x !== '' && x !== h; });
    latencies.push(performance.now() - t);
    n += 1;
  }
  return { n, latencies };
}
const token = (page) => page.eval(`sessionStorage.getItem('devtrack-v2-session')`);

/** 1. Desktop: a full journey with a clear interest. */
async function desktopJourney() {
  const debugPort = await launch();
  const port = await freePort();
  const url = `http://127.0.0.1:${port}/`;
  const server = startServer(port, '--dev-demo');
  stop.push(() => server.child.kill());
  await server.ready;
  const desktop = await Page.open(debugPort, url);
  await beforeSteps(desktop, 'desktop');
  await desktop.shot('desktop-3-stage');
  await audit(desktop, 'desktop stage');
  await answer(desktop, () => 4, 1);
  await audit(desktop, 'desktop question');
  await desktop.shot('desktop-4-question');
  await desktop.click('Next');
  await until('the missing-answer message', () => desktop.eval(`document.querySelector('main [role=alert]').textContent.includes('Choose an answer first') && document.activeElement.type === 'radio'`));
  check('Next without an answer explains itself and moves focus to the answers', true);
  await desktop.shot('desktop-5-missing-answer');
  const run = await answer(desktop, (h, n) => (/screen|page|look|draw|design|website|button/i.test(h) ? 4 : n % 9 === 0 ? 2 : n % 11 === 0 ? 'skip' : 0));
  await desktop.waitHeading('That’s everything');
  await audit(desktop, 'desktop done');
  check('a full journey ends within 50 questions', run.n + 1 <= 50, `${run.n + 1} questions`);
  const sorted = [...run.latencies].sort((a, b) => a - b);
  check('answer to next question, including the transition (measured)', true, `median ${Math.round(sorted[sorted.length >> 1])} ms, slowest ${Math.round(sorted.at(-1))} ms`);
  await desktop.click('See my summary');
  await desktop.waitHeading('What your answers point to today');
  await audit(desktop, 'desktop summary');
  await desktop.shot('desktop-6-summary');
  check('the summary lists 16 directions', (await desktop.eval(`document.querySelectorAll('main h3').length`)) === 16);
  const { metrics } = await desktop.send('Performance.getMetrics');
  const metric = (n) => metrics.find((m) => m.name === n)?.value ?? 0;
  const paint = await desktop.eval(`performance.getEntriesByName('first-contentful-paint')[0]?.startTime`);
  check('page measurements', true, `first paint ${Math.round(paint)} ms, script heap ${(metric('JSHeapUsedSize') / 1e6).toFixed(1)} MB, ${metric('Nodes')} DOM nodes`);
  const old = await token(desktop);
  await desktop.click('Delete my answers');
  await desktop.waitHeading('Your answers are deleted');
  check('deleting removes the key and the session', (await token(desktop)) === null && (await fetch(`${url}api/v2/session`, { headers: { authorization: `Bearer ${old}` } })).status === 401);
  check('no script error, blocked resource or console error on desktop', desktop.problems.length === 0, desktop.problems.join(' | '));
  await desktop.close();
}

/** 2. Keyboard only, with reduced motion. */
async function keyboardOnly() {
  const debugPort = await launch();
  const port = await freePort();
  const url = `http://127.0.0.1:${port}/`;
  const server = startServer(port, '--dev-demo');
  stop.push(() => server.child.kill());
  await server.ready;
  const keys = await Page.open(debugPort, url, { reducedMotion: true });
  const press = async (label) => {
    for (let i = 0; i < 25; i += 1) {
      if ((await keys.eval(`document.activeElement.textContent.trim()`)) === label) { await keys.enter(); return; }
      await keys.tab();
    }
    throw new Error(`Tab never reached "${label}"`);
  };
  await keys.waitHeading('What kind');
  await press('See how it works');
  for (const h of ['How it works', 'What the summary', 'Your privacy']) { await keys.waitHeading(h); await press(h === 'Your privacy' ? 'Start the questions' : 'Next'); }
  await keys.waitHeading('Your interests');
  await press('Continue');
  await until('question 1', async () => (await keys.heading()).startsWith('Question 1:'));
  const focused = await until('focus on the heading', () => keys.eval(`document.activeElement.tagName === 'H1' && document.activeElement.textContent.startsWith('Question 1:')`), 1000).catch(() => false);
  check('focus starts at the question heading within a second', focused);
  await keys.tab();
  await keys.space();
  await keys.key('ArrowDown', 'ArrowDown', 40);
  check('arrow keys choose an answer', (await keys.eval(`document.querySelector('main input:checked')?.value`)) === '2');
  check('the focused answer has a visible focus highlight', parseFloat(await keys.eval(`getComputedStyle(document.activeElement.closest('.dt-option')).outlineWidth`)) >= 2);
  await keys.shot('keyboard-focus');
  await keys.enter();
  await until('question 2', async () => (await keys.heading()).startsWith('Question 2:'));
  check('Enter sends the answer; a session works with the keyboard alone', true);
  check('reduced motion: no movement is applied', (await keys.eval(`(() => { const t = getComputedStyle(document.querySelector('main > div')).transform; return t === 'none' || t === 'matrix(1, 0, 0, 1, 0, 0)'; })()`)));
  for (let i = 0; i < 10 && (await keys.eval(`document.activeElement.textContent.trim()`)) !== 'Stop'; i += 1) await keys.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9, modifiers: 8 });
  await keys.enter();
  await until('the dialog', () => keys.eval(`document.querySelector('dialog').open`));
  await audit(keys, 'stop dialog');
  await keys.shot('stop-dialog');
  await keys.key('Escape', 'Escape', 27);
  await until('the dialog to close', () => keys.eval(`!document.querySelector('dialog').open`));
  check('Escape closes the dialog and returns focus to Stop', (await keys.eval(`document.activeElement.textContent.trim()`)) === 'Stop');
  await keys.close();
}

/** 3. Mobile, dark: interruption, restoration, server failure, stopping early. */
async function phoneInterruptions() {
  const debugPort = await launch();
  const port = await freePort();
  const url = `http://127.0.0.1:${port}/`;
  let server = startServer(port, '--dev-demo');
  stop.push(() => server.child.kill());
  await server.ready;
  const phone = await Page.open(debugPort, url, { width: 360, height: 740, dark: true });
  await beforeSteps(phone, 'mobile');
  await answer(phone, (_h, n) => (n % 2 ? 'untried' : 3), 5);
  await phone.shot('mobile-4-question');
  const before = await phone.heading();
  await phone.send('Page.reload');
  await phone.waitHeading('Welcome back');
  await audit(phone, 'mobile welcome back');
  await phone.shot('mobile-5-welcome-back');
  check('a reload offers to carry on', (await phone.eval(`document.querySelector('main').textContent`)).includes('You have been through 5 questions, and your answers are still here'));
  await phone.click('Carry on');
  await phone.waitHeading('Your interests');
  await phone.click('Continue');
  await until('the same question', async () => (await phone.heading()) === before);
  check('restoration returns to exactly the same question', true);
  // The server stops (this one keeps sessions in memory), and comes back without the session.
  server.child.kill();
  await phone.eval(`document.querySelectorAll('main input[type=radio]')[3].click()`);
  await phone.click('Next');
  await until('the connection message', () => phone.eval(`document.querySelector('.dt-notice')?.textContent.includes('could not reach DevTrack')`));
  check('a lost connection keeps the question and the chosen answer', (await phone.heading()) === before && (await phone.eval(`document.querySelector('main input:checked')?.value`)) === '4');
  await phone.shot('mobile-6-connection-lost');
  server = startServer(port, '--dev-demo');
  await server.ready;
  await phone.click('Try again');
  await phone.waitHeading('This session has ended');
  check('a session that no longer exists is explained, not shown as an error', (await token(phone)) === null);
  await phone.click('Start again');
  phone.last = undefined;
  await beforeSteps(phone);
  await answer(phone, () => 3, 3);
  await phone.click('Stop');
  await phone.click('Stop and see my summary');
  await phone.waitHeading('You’ve stopped here');
  await phone.click('See my summary');
  await phone.waitHeading('What your answers point to today');
  await audit(phone, 'mobile summary');
  await phone.shot('mobile-7-summary');
  await phone.close();
}

/** 4. Tablet, and 400% zoom (a 1280px window at 400% is 320px wide). */
async function tabletAndZoom() {
  const debugPort = await launch();
  const port = await freePort();
  const url = `http://127.0.0.1:${port}/`;
  const server = startServer(port, '--dev-demo');
  stop.push(() => server.child.kill());
  await server.ready;
  for (const [name, width] of [['tablet', 820], ['at400percent', 320]]) {
    const page = await Page.open(debugPort, url, { width, height: 1000 });
    await beforeSteps(page, name);
    await answer(page, () => 2, 1);
    await audit(page, `${name} question`);
    await page.shot(`${name}-4-question`);
    await page.close();
  }
}

/** 5. Student mode: blocked, whatever the address says. */
async function studentBlocked() {
  const debugPort = await launch();
  const studentPort = await freePort();
  const student = startServer(studentPort);
  stop.push(() => student.child.kill());
  await student.ready;
  const blocked = await Page.open(debugPort, `http://127.0.0.1:${studentPort}/?dev-demo=1&mode=demonstration#demo`);
  await blocked.waitHeading('DevTrack isn’t open yet');
  await audit(blocked, 'student blocked');
  await blocked.shot('student-blocked');
  check('student mode shows no start button and no demonstration', !(await blocked.eval(`document.body.textContent.includes('See how it works') || document.body.textContent.includes('demonstration')`)));
  await blocked.close();

  // The files a browser receives hold no question and nothing about the release rules.
  const built = join(ROOT, 'dist-v2');
  const files = readdirSync(built, { recursive: true }).map(String).filter((f) => /\.(js|css|html|map|json)$/.test(f));
  const all = files.map((f) => readFileSync(join(built, f), 'utf8')).join('\n');
  const { createSampleQuestionBank } = await import('../../../src/v2/content/sampleQuestionBank.ts');
  const texts = createSampleQuestionBank().questions.map((q) => q.text ?? q.scenario).filter((t) => typeof t === 'string');
  check('the built page holds no question text, policy or release setting', texts.length > 100 && !texts.some((t) => all.includes(t)) && !/dev-draft|student-r21|minReleaseStatus|--dev-demo|RELEASED_BANK|sourceMappingURL/.test(all), `${texts.length} texts, ${files.length} files`);

  // A tab left open in the demonstration, after the same address starts serving student mode.
  const port = await freePort();
  const demo = startServer(port, '--dev-demo');
  stop.push(() => demo.child.kill());
  await demo.ready;
  const old = await Page.open(debugPort, `http://127.0.0.1:${port}/`);
  await beforeSteps(old);
  await answer(old, () => 2, 1);
  const gone = new Promise((resolve) => demo.child.once('exit', resolve));
  demo.child.kill();
  await gone;
  const now = startServer(port);
  stop.push(() => now.child.kill());
  await now.ready;
  await old.eval(`document.querySelectorAll('main input[type=radio]')[1].click()`);
  await old.click('Next');
  await old.waitHeading('This session has ended');
  check('an old demonstration tab gets no further question from a student server', !(await old.heading()).startsWith('Question') && (await old.eval(`document.querySelectorAll('main input').length`)) === 0, await old.heading());
  await old.click('Start again');
  await old.waitHeading('DevTrack isn’t open yet');
  await old.send('Page.reload');
  await sleep(500);
  await old.waitHeading('DevTrack isn’t open yet');
  check('and is told that DevTrack is not open, also after a reload', !(await old.eval(`document.body.textContent.includes('See how it works')`)));
  await old.close();
}

/**
 * 6. Answers sent while something goes wrong. What is saved must be what the person last chose, or they must be
 * told otherwise; and nothing that arrives late may bring a deleted session back to the screen.
 */
async function interruptedAnswers() {
  const debugPort = await launch();
  const port = await freePort();
  const url = `http://127.0.0.1:${port}/`;
  const server = startServer(port, '--dev-demo');
  stop.push(() => server.child.kill());
  await server.ready;
  const page = await Page.open(debugPort, url);
  await beforeSteps(page);
  await answer(page, () => 2, 1);
  const pick = (i) => page.eval(`document.querySelectorAll('main input[type=radio]')[${i}].click()`);
  const saved = async (position, itemId, value) => (await fetch(`${url}api/v2/session/answers`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${await token(page)}` }, body: JSON.stringify({ position, itemId, status: 'answered', value }) })).status === 200;
  const current = async () => (await (await fetch(`${url}api/v2/session`, { headers: { authorization: `Bearer ${await token(page)}` } })).json()).question;
  const notice = () => page.eval(`document.querySelector('.dt-notice')?.textContent ?? ''`);
  const next = async (from) => until('the next question', async () => { const x = await page.heading(); return x !== '' && x !== from; });
  await page.eval(`window.realFetch = window.fetch; 1`);

  // The request never leaves; the person changes their mind before trying again.
  let q = await current();
  let from = await page.heading();
  await page.eval(`window.fetch = () => Promise.reject(new TypeError('offline')); 1`);
  await pick(1);
  await page.click('Next');
  await until('the connection message', async () => (await notice()).includes('could not reach DevTrack'));
  await page.eval(`window.fetch = window.realFetch; 1`);
  await pick(3);
  await sleep(200);
  await page.click((await notice()).includes('Try again') ? 'Try again' : 'Next');
  await next(from);
  check('after a lost connection, a changed choice is what gets saved', await saved(q.position, q.itemId, '4'));

  // The answer is stored but the reply is lost, and the person changes their mind: they must be told.
  q = await current();
  from = await page.heading();
  await page.eval(`window.fetch = async (...a) => { await window.realFetch(...a); throw new TypeError('reply lost'); }; 1`);
  await pick(1);
  await page.click('Next');
  await until('the connection message', async () => (await notice()).includes('could not reach DevTrack'));
  await page.eval(`window.fetch = window.realFetch; 1`);
  await pick(3);
  await sleep(200);
  await page.click((await notice()).includes('Try again') ? 'Try again' : 'Next');
  await next(from);
  check('an answer that was already saved is kept, and the page says so', (await saved(q.position, q.itemId, '2')) && (await notice()).includes('already saved'));
  await audit(page, 'question with a message');
  await page.shot('already-saved-message');

  // A slow answer comes back after the session was deleted.
  await page.eval(`window.fetch = async (...a) => { const r = await window.realFetch(...a); if (String(a[0]).endsWith('/answers')) await new Promise((f) => setTimeout(f, 1500)); return r; }; 1`);
  await pick(1);
  await page.click('Next');
  await sleep(200);
  await page.click('Stop');
  await page.click('Delete my answers');
  await page.waitHeading('Your answers are deleted');
  await sleep(2000);
  check('a late reply does not bring a deleted session back', (await page.heading()).includes('Your answers are deleted'), await page.heading());
  await page.close();
}

/**
 * 7. Replies that are wrong, partly wrong or cut off (M90). `spoil` changes the next real reply inside the page, so the
 * server has done its work and only the page's reaction is tested. Phone size: that is where a message is easily missed.
 */
async function spoiledReplies() {
  const debugPort = await launch();
  const port = await freePort();
  const url = `http://127.0.0.1:${port}/`;
  const server = startServer(port, '--dev-demo');
  stop.push(() => server.child.kill());
  await server.ready;
  const page = await Page.open(debugPort, url, { width: 360, height: 500 });
  const notice = () => page.eval(`document.querySelector('.dt-notice')?.textContent ?? ''`);
  const text = () => page.eval(`document.querySelector('main')?.textContent ?? ''`);
  const pick = (i) => page.eval(`document.querySelectorAll('main input[type=radio]')[${i}].click()`);
  const stored = async (key) => (await (await fetch(`${url}api/v2/session`, { headers: { authorization: `Bearer ${key}` } })).json()).answered;
  const real = () => page.eval(`window.fetch = window.realFetch; 1`);
  /** `change` is the body of a function of the parsed reply; `path` picks the request; it stays until real(). */
  const spoil = (path, change, status = 200) => page.eval(`window.fetch = async (...a) => { const r = await window.realFetch(...a); window.sent = (window.sent ?? 0) + 1; if (!String(a[0]).endsWith('${path}')) return r; const d = r.status === 204 ? null : await r.json(); const x = ((d) => { ${change} })(d); return x instanceof Response ? x : Response.json(x, { status: ${status} }); }; 1`);
  await beforeSteps(page);
  await answer(page, () => 2, 2);
  await page.eval(`window.realFetch = window.fetch; 1`);
  const key = await token(page);
  const at = await page.heading();

  // One text is missing. The answer itself was saved.
  await spoil('/answers', `d.session.question.text = ''; return d;`);
  await pick(1);
  await page.eval(`window.scrollTo(0, document.body.scrollHeight); [...document.querySelectorAll('main button')].find((b) => b.textContent.trim() === 'Next').focus({ preventScroll: true }); 1`);
  await page.enter();
  await sleep(700);
  check('a reply without the question text: the old question stays, with a message', (await page.heading()) === at && (await notice()).includes('Try again'), await page.heading());
  check('the message does not claim that the answer was or was not saved', (await notice()).includes('may already have been saved'), await notice());
  check('on a small screen the message is moved into view', await page.eval(`(() => { const b = document.querySelector('.dt-notice')?.getBoundingClientRect(); return b !== undefined && b.top >= 0 && b.bottom <= innerHeight; })()`));
  check('the chosen answer is still selected', (await page.eval(`document.querySelector('main input:checked')?.value`)) === '2');
  await audit(page, 'question after an unusable reply');
  await page.shot('mobile-8-unusable-reply');
  // Trying again fails again: a keyboard user must not be thrown back to the top of the page.
  await page.eval(`[...document.querySelectorAll('.dt-notice button')][0]?.focus(); 1`);
  await page.enter();
  await sleep(500);
  check('after a second failure the focus is still on "Try again"', (await page.eval(`document.activeElement.textContent.trim()`)) === 'Try again', await page.eval(`document.activeElement.tagName`));
  await real();
  await page.click('Try again').catch(() => undefined);
  await sleep(700);
  check('trying again goes on, and the answer was counted once', (await stored(key)) === 3 && (await page.heading()).startsWith('Question 4:'), `${await stored(key)} stored, ${await page.heading()}`);

  // A wrong page in between, and a reply that breaks off.
  for (const [name, change, expected] of [['an HTML page instead of a reply', `return new Response('<html>Sign in</html>', { status: 200 });`, 'could not use'], ['a reply that breaks off', `return new Response(new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode('{"dup')); c.error(new TypeError('cut')); } }), { status: 200 });`, 'could not reach'], ['an unknown error with technical text', `return Response.json({ error: { code: 'E_DB', message: 'SQLITE_CORRUPT at C:/x.ts' } }, { status: 500 });`, 'Something went wrong']]) {
    const from = await page.heading();
    await spoil('/answers', change);
    await pick(0);
    await page.click('Next');
    await sleep(500);
    check(`${name}: right message, same question, no technical text`, (await notice()).includes(expected) && !/SQLITE|html|E_DB/.test(await notice()) && (await page.heading()) === from, await notice());
    await real();
    await page.click('Try again').catch(() => undefined);
    await sleep(700);
  }

  // Deleting: any "OK" that is not the server's own confirmation must not be shown as success.
  await page.eval(`window.fetch = async (...a) => a[1]?.method === 'DELETE' ? Response.json({}) : window.realFetch(...a); 1`);
  await page.click('Stop');
  await page.click('Delete my answers');
  await sleep(500);
  check('a delete that was not confirmed is not reported as done', !(await text()).includes('Your answers are deleted') && (await stored(key)) > 0, (await text()).slice(0, 80));
  await real();
  if ((await text()).includes('Your answers are deleted')) { await page.close(); throw new Error('the rest of this section needs the session'); }

  // The summary is incomplete: no half summary, and the answers can still be deleted.
  await page.click('Stop');
  await page.click('Stop and see my summary');
  await page.waitHeading('You’ve stopped here');
  await spoil('/result', `delete d.limitations; return d;`);
  await page.click('See my summary');
  await sleep(600);
  check('an incomplete summary is not shown', (await page.heading()).includes('You’ve stopped here') && (await notice()).includes('Try again'), await page.heading());
  await audit(page, 'finished, summary not usable');
  await page.shot('mobile-9-summary-not-usable');
  await real();
  await page.eval(`window.scrollTo(0, 0); 1`);
  await page.click('Try again');
  await page.waitHeading('What your answers point to today');
  check('trying again shows the complete summary', (await page.eval(`document.querySelectorAll('main h3').length`)) === 16);

  // Reload while the server's first reply is unusable, then while it is gone.
  await page.send('Page.addScriptToEvaluateOnNewDocument', { source: `window.realFetch = window.fetch; window.fetch = async (...a) => String(a[0]).endsWith('/session') ? Response.json({ state: 'in_progress' }) : window.realFetch(...a);` }).then((x) => { page.script = x.identifier; });
  await page.send('Page.reload');
  await page.waitHeading('Something isn’t working');
  await audit(page, 'unusable reply at the start');
  await page.shot('mobile-10-problem');
  check('at the start: an explanation, "Try again", and a way to delete', (await text()).includes('Try again') && (await text()).includes('Delete my answers'));
  await real();
  await page.click('Try again');
  await page.waitHeading('You’ve stopped here');
  check('the finished session is found again', (await token(page)) === key);
  await page.click('Delete my answers');
  await page.waitHeading('Your answers are deleted');
  check('answers can be deleted from the finished screen', (await fetch(`${url}api/v2/session`, { headers: { authorization: `Bearer ${key}` } })).status === 401);
  await page.close();
}

/** 8. A session that ends in the middle: closed, changed or expired. Also a connection lost before the page is open. */
async function endings() {
  const debugPort = await launch();
  const port = await freePort();
  const url = `http://127.0.0.1:${port}/`;
  const server = startServer(port, '--dev-demo');
  stop.push(() => server.child.kill());
  await server.ready;
  const page = await Page.open(debugPort, url);
  const text = () => page.eval(`document.querySelector('main')?.textContent ?? ''`);
  const status = async (key) => (await fetch(`${url}api/v2/session`, { headers: { authorization: `Bearer ${key}` } })).status;
  await page.eval(`window.realFetch = window.fetch; 1`);
  const begin = async () => {
    await page.eval(`window.fetch = window.realFetch; 1`);
    await beforeSteps(page);
    await answer(page, () => 2, 1);
    return token(page);
  };
  /** The next answer is refused with this error; everything else reaches the server. */
  const refuse = async (code, http) => {
    await page.eval(`window.fetch = async (...a) => String(a[0]).endsWith('/answers') ? Response.json({ error: { code: '${code}', message: 'Synthetic message.' } }, { status: ${http} }) : window.realFetch(...a); 1`);
    await page.eval(`document.querySelectorAll('main input[type=radio]')[1].click()`);
    await page.click('Next');
    await sleep(500);
  };

  let key = await begin();
  await refuse('RELEASE_BLOCKED', 403);
  check('closed during a session: it does not say that nothing is stored', !(await text()).includes('nothing about you was stored') && (await status(key)) === 200, (await text()).slice(0, 80));
  await audit(page, 'closed during a session');
  await page.click('Delete my answers');
  await page.waitHeading('Your answers are deleted');
  check('closed during a session: the answers can still be deleted', (await status(key)) === 401);

  await page.click('Start again');
  await sleep(500);
  key = await begin();
  await refuse('VERSION_CHANGED', 409);
  await audit(page, 'questions changed during a session');
  await page.click('Delete my answers');
  await page.waitHeading('Your answers are deleted');
  check('questions changed during a session: the answers can still be deleted', (await status(key)) === 401);

  await page.click('Start again');
  await sleep(500);
  key = await begin();
  await refuse('SESSION_EXPIRED', 401);
  await audit(page, 'expired during a session');
  check('expired during a session: it says so, forgets the key and offers a new start', (await token(page)) === null && (await text()).includes('Start again'), await page.heading());
  await page.click('Start again');
  await sleep(500);

  // Two quick presses are one answer, and the next question is not answered by the second one.
  key = await begin();
  await page.eval(`document.querySelectorAll('main input[type=radio]')[1].click()`);
  await page.eval(`(() => { const b = [...document.querySelectorAll('main button')].find((x) => x.textContent.trim() === 'Next'); b.click(); b.click(); b.click(); })(); 1`);
  await sleep(700);
  check('pressing "Next" three times quickly sends one answer', (await (await fetch(`${url}api/v2/session`, { headers: { authorization: `Bearer ${key}` } })).json()).answered === 2);

  // The connection is gone while the page opens, stays gone, and comes back.
  await page.send('Page.addScriptToEvaluateOnNewDocument', { source: `window.realFetch = window.fetch; window.tries = 0; window.fetch = async () => { window.tries += 1; throw new TypeError('down'); };` });
  await page.send('Page.reload');
  await page.waitHeading('We can’t reach DevTrack');
  await page.eval(`[...document.querySelectorAll('main button')].find((b) => b.textContent.trim() === 'Try again').focus(); 1`);
  await page.eval(`window.said = []; new MutationObserver(() => window.said.push(document.querySelector('main [role=status]')?.textContent)).observe(document.querySelector('main'), { subtree: true, childList: true, characterData: true }); 1`);
  await page.enter();
  await sleep(500);
  check('no connection at the start: a second failure is announced again and keeps the focus', await page.eval(`window.tries === 2 && window.said.some((t) => t?.includes('Trying again')) && window.said.at(-1).includes('could not reach') && document.activeElement.textContent.trim() === 'Try again'`), JSON.stringify(await page.eval(`window.said`)));
  await page.eval(`window.fetch = window.realFetch; 1`);
  await page.enter();
  await page.waitHeading('Welcome back');
  check('when the connection is back, the session is found again', (await token(page)) === key);
  await page.close();
}

/** 9. The page itself fails: an explanation and a way on, never an empty page. */
async function pageFailure() {
  const debugPort = await launch();
  const port = await freePort();
  const server = startServer(port, '--dev-demo');
  stop.push(() => server.child.kill());
  await server.ready;
  const page = await Page.open(debugPort, `http://127.0.0.1:${port}/`);
  await beforeSteps(page);
  await answer(page, () => 2, 2);
  // Replies are checked before they are shown, so the fault is planted in the browser itself: the next question's form cannot be made.
  await page.eval(`document.querySelectorAll('main input[type=radio]')[1].click()`);
  await page.eval(`(() => { const real = document.createElement; Document.prototype.createElement = function (...a) { if (a[0] === 'form') throw new Error('planted fault'); return real.apply(this, a); }; })(); 1`);
  await page.click('Next');
  await sleep(500);
  check('a fault of the page is explained, not shown as an empty page', (await page.heading()) === 'This page stopped working', await page.eval(`document.body.textContent.trim().slice(0, 80)`));
  await audit(page, 'page that stopped working');
  await page.click('Reload this page');
  await page.waitHeading('Welcome back');
  check('after the reload all answers are still there, with the one saved just before the fault', (await page.eval(`document.querySelector('main').textContent`)).includes('You have been through 3 questions'));
  await page.close();
}

try {
  // The timed journey runs alone; the others do not depend on each other.
  await desktopJourney();
  const rest = await Promise.allSettled([keyboardOnly(), phoneInterruptions(), tabletAndZoom(), studentBlocked(), interruptedAnswers(), spoiledReplies(), pageFailure(), endings()]);
  for (const x of rest) if (x.status === 'rejected') check('a section ran to its end', false, x.reason.message);
} catch (error) {
  check('the check ran to the end', false, error.message);
} finally {
  for (const s of stop) s();
  await sleep(500);
  for (const p of profiles) rmSync(p, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
}
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length} of ${results.length} checks passed.`);
process.exitCode = failed.length === 0 ? 0 : 1;
