/** Mega mission 26: rendered markup of every screen (server rendering; no browser needed). SYNTHETIC sessions. */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { BeforeScreen, BlockedScreen, DoneScreen, EndedScreen, LoadingScreen, QuestionScreen, StageScreen, UnreachableScreen, WelcomeBackScreen, WelcomeScreen } from '../../../src/v2/web/screens.tsx';
import { Boundary, StoppedScreen } from '../../../src/v2/web/boundary.tsx';
import { ResultScreen } from '../../../src/v2/web/resultScreen.tsx';
import { BEFORE_STEPS } from '../../../src/v2/web/copy.ts';
import { demoService, lastOption, runToEnd, varied } from '../server/helpers.ts';

const none = (): void => {};
const { service } = demoService();
const { token, session } = service.createSession({ acknowledged: true });
const resultOf = (pick = varied) => {
  const t = service.createSession({ acknowledged: true }).token;
  runToEnd(service, t, pick);
  return service.getResult(t);
};
const result = resultOf();
const SCREENS: Record<string, React.JSX.Element> = {
  unreachable: <UnreachableScreen message="Not reachable" onRetry={none} />,
  blocked: <BlockedScreen message="Not open to students yet." />,
  problem: <UnreachableScreen reached message="Not usable" onRetry={none} onDelete={none} />,
  'blocked during a session': <BlockedScreen message="Not open to students yet." onDelete={none} />,
  'question without its optional texts': <QuestionScreen session={{ ...session, question: { ...session.question!, why: '', stageIntro: '' } }} busy={false} onAnswer={none} />,
  welcome: <WelcomeScreen onNext={none} />,
  stopped: <StoppedScreen onReload={none} />,
  ...Object.fromEntries(BEFORE_STEPS.map((_, i) => [`before ${i + 1}`, <BeforeScreen step={i} consent={null} busy={false} onStep={none} onStart={none} />])),
  consent: <BeforeScreen step={BEFORE_STEPS.length} consent={{ version: 't', statements: ['Synthetic statement.'] }} busy={false} onStep={none} onStart={none} />,
  'welcome back': <WelcomeBackScreen session={session} onContinue={none} onDelete={none} />,
  stage: <StageScreen session={session} onContinue={none} />,
  question: <QuestionScreen session={session} busy={false} onAnswer={none} />,
  done: <DoneScreen session={{ ...session, state: 'completed', question: null }} busy={false} onResult={none} onDelete={none} />,
  deleted: <EndedScreen reason="deleted" onAgain={none} onDelete={none} />,
  expired: <EndedScreen reason="expired" onAgain={none} onDelete={none} />,
  changed: <EndedScreen reason="changed" onAgain={none} onDelete={none} />,
  result: <ResultScreen result={result} busy={false} onDelete={none} />,
  'result without a suggestion': <ResultScreen result={resultOf(lastOption)} busy={false} onDelete={none} />,
};

describe.each(Object.entries(SCREENS))('%s screen', (_name, element) => {
  const html = renderToStaticMarkup(element);
  it('has exactly one main heading, and no heading level is skipped', () => {
    const levels = [...html.matchAll(/<h([1-6])/g)].map((m) => Number(m[1]));
    expect(levels.filter((l) => l === 1)).toHaveLength(1);
    expect(levels[0]).toBe(1);
    levels.forEach((l, i) => expect(l - (levels[i - 1] ?? 0)).toBeLessThanOrEqual(1));
  });
  it('makes no claim the assessment cannot support, and uses no inline style or script', () => {
    const text = html.replace(/\d+% of your \d+ rated answers used the same answer/g, '');
    expect(text.match(/.{0,30}(\d\s?%|best career|perfect|guaranteed|accurate match|we predict).{0,30}/i)?.[0]).toBeUndefined();
    expect(html).not.toMatch(/ style=|<script/);
  });
});

describe('details that matter', () => {
  it('"nothing about you was stored" is said only when that is true; otherwise the answers can be deleted', () => {
    const [closed, during] = ['blocked', 'blocked during a session'].map((k) => renderToStaticMarkup(SCREENS[k]!));
    expect(closed).toContain('nothing about you was stored');
    expect(closed).not.toContain('Delete my answers');
    expect(during).not.toContain('nothing about you was stored');
    expect(during).toContain('Delete my answers');
  });
  it('every screen that can hold a session offers to delete it', () => {
    for (const k of ['problem', 'welcome back', 'done', 'changed', 'result']) expect(renderToStaticMarkup(SCREENS[k]!), k).toContain('Delete my answers');
    for (const k of ['unreachable', 'deleted', 'expired']) expect(renderToStaticMarkup(SCREENS[k]!), k).not.toContain('Delete my answers');
  });
  it('a missing explanation leaves no empty box behind', () => {
    expect(renderToStaticMarkup(SCREENS.question!)).toContain('Why am I being asked this?');
    expect(renderToStaticMarkup(SCREENS['question without its optional texts']!)).not.toContain('Why am I being asked this?');
    expect(renderToStaticMarkup(<StageScreen session={{ ...session, question: { ...session.question!, stageIntro: '' } }} onContinue={none} />)).not.toMatch(/<p[^>]*><\/p>/);
  });
  it('the question names its group and offers every answer, "not tried" and skip', () => {
    const html = renderToStaticMarkup(SCREENS.question!);
    expect(html).toContain('role="radiogroup" aria-label="Your answer"');
    expect(html.match(/type="radio"/g)).toHaveLength(session.question!.options.length + 1);
    expect(html).toContain('tried this yet');
    expect(html).toContain('Skip this question');
    expect(html).toContain('Draft question, not yet reviewed by experts');
    expect(html).not.toMatch(/checked=""/);
  });
  it('the result shows every direction once, the limits, and a way to delete', () => {
    const html = renderToStaticMarkup(SCREENS.result!);
    expect(html.match(/<h3>/g)).toHaveLength(16);
    expect(html).toContain('has not been validated with students');
    expect(html).toContain('not ranked');
    expect(html).toContain('Delete my answers');
    expect(html).toContain('do not use this summary to make a decision');
  });
  it('without a supportable suggestion, no leading group appears and the reason comes first', () => {
    const html = renderToStaticMarkup(SCREENS['result without a suggestion']!);
    expect(html).not.toContain('dt-group-leading');
    expect(html.indexOf('dt-headline')).toBeLessThan(html.indexOf('dt-group-'));
  });
  it('the loading message is announced', () => expect(renderToStaticMarkup(<LoadingScreen />)).toContain('role="status"'));
  it('nothing about a session is lost by rendering it', () => expect(service.getSession(token)).toEqual(session));
});

describe('isolation', () => {
  const dir = join(__dirname, '..', '..', '..', 'src', 'v2', 'web');
  const files = readdirSync(dir).filter((f) => /\.tsx?$/.test(f));
  it('the web app imports only itself, the shared contracts, React and Motion', () => {
    const imports = files.flatMap((f) => [...readFileSync(join(dir, f), 'utf8').matchAll(/from '([^']+)'|import '([^']+)'/g)].map((m) => m[1] ?? m[2]!));
    expect([...new Set(imports.filter((i) => !i.startsWith('./')))].sort()).toEqual(['../server/contracts.ts', 'motion/react', 'react', 'react-dom/client']);
  });
  it('the web app never writes raw HTML, evaluates text or contacts another address', () => {
    const source = files.map((f) => readFileSync(join(dir, f), 'utf8')).join('\n');
    expect(source).not.toMatch(/dangerouslySetInnerHTML|innerHTML|\beval\(|new Function|https?:\/\/|localStorage|document\.cookie/);
  });
});

it('a page that fails switches to the explanation; a page that works is shown as it is', () => {
  expect(Boundary.getDerivedStateFromError()).toEqual({ failed: true });
  expect(renderToStaticMarkup(<Boundary><p>fine</p></Boundary>)).toBe('<p>fine</p>');
});
