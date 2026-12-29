/**
 * M62: every sentence that explains a result must be true for that result (M61-01, M61-02, M61-03).
 * Checked on the text a person sees: the rendered page and the terminal report. All answers are SYNTHETIC.
 */
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { replaySession, type SessionSnapshot } from '../../../src/v2/adaptive/engine.ts';
import { buildAdaptiveReport, renderAdaptiveReport, type AdaptiveReport } from '../../../src/v2/adaptive/report.ts';
import { addAnswer, EMPTY_COUNTS, targetStatus, type ResponseClass, type TargetCounts } from '../../../src/v2/adaptive/scoring.ts';
import { interestRespondent, randomRespondent, runSynthetic, type Respondent } from '../../../src/v2/adaptive/simulation.ts';
import { buildResultView } from '../../../src/v2/server/resultView.ts';
import { ResultScreen } from '../../../src/v2/web/resultScreen.tsx';
import { engineFor } from '../adaptive/helpers.ts';

interface Shown {
  /** Career name -> the heading it stands under and its own text. */
  readonly careers: ReadonlyMap<string, { readonly group: string; readonly text: string }>;
  readonly text: string;
}

const plain = (html: string): string => html.replace(/<[^>]+>/g, ' ').replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ');

function page(report: AdaptiveReport): Shown & { readonly html: string } {
  const html = renderToStaticMarkup(<ResultScreen result={buildResultView(report, 'demonstration')} busy={false} onDelete={() => undefined} />);
  const careers = new Map<string, { group: string; text: string }>();
  for (const [, group, body] of html.matchAll(/<section class="dt-group dt-group-(\w+)"(.*?)<\/section>/gs)) {
    for (const block of body!.split('<details class="dt-career"').slice(1)) careers.set(plain(block.match(/<h3>(.*?)<\/h3>/)![1]!), { group: group!, text: plain(block) });
  }
  expect(careers.size).toBe(16);
  return { careers, text: plain(html), html };
}

function terminal(report: AdaptiveReport): Shown {
  const lines = renderAdaptiveReport(report, { width: 100_000 }).split('\n');
  const names = new Set(report.careers.map((c) => c.name));
  const careers = new Map<string, { group: string; text: string }>();
  let group = '';
  let name = '';
  lines.forEach((line, i) => {
    if (lines[i + 1]?.startsWith('  What this group means:')) [group, name] = [line, ''];
    else if (/^\S/.test(line)) name = '';
    else if (names.has(line.trim()) && line === `  ${line.trim()}`) careers.set((name = line.trim()), { group, text: '' });
    else if (name !== '') careers.get(name)!.text += `${line.trim()} `;
  });
  expect(careers.size).toBe(16);
  return { careers, text: lines.join(' ').replace(/\s+/g, ' ') };
}

const VIEWS = [['page', page], ['terminal', terminal]] as const;

const run = (respondent: Respondent, seed = 'm62'): AdaptiveReport => runSynthetic(engineFor(seed), 'synthetic', respondent).report;
const engine = engineFor('m62');
const base: SessionSnapshot = runSynthetic(engine, 'base', interestRespondent({ security_defense: 5 })).snapshot;
const answers = (classes: string): TargetCounts => [...classes].reduce((c, k) => addAnswer(c, ({ H: 'high', M: 'middle', L: 'low' } as Record<string, ResponseClass>)[k]!), EMPTY_COUNTS);
/** A finished session in which the named areas have exactly these answers. */
const withAnswers = (areas: Readonly<Record<string, TargetCounts>>, rest?: TargetCounts): AdaptiveReport =>
  buildAdaptiveReport(engine, { ...base, counts: new Map([...base.counts].map(([t, c]) => [t, areas[t] ?? (rest !== undefined && engine.model.domainIds.includes(t) ? rest : c)])) }, 'completed');

const SETS = ['H', 'M', 'L'].flatMap((a) => [a, ...['H', 'M', 'L'].flatMap((b) => [a + b, ...['H', 'M', 'L'].map((c) => a + b + c)])]);
const MULTISETS = [...new Set(SETS.map((s) => [...s].sort().join('')))];
const changes = (s: string): string[] => [...s].flatMap((old, i) => ['H', 'M', 'L'].filter((k) => k !== old).map((k) => s.slice(0, i) + k + s.slice(i + 1)));
const without = (s: string): string[] => [...s].map((_, i) => s.slice(0, i) + s.slice(i + 1));
const isLead = (group: string): boolean => /^leading_|YOUR ANSWERS POINT HERE|Your answers point here/.test(group);

const SAYS_STABLE = /If any one answer were left out, the others would still lean the same way\./;
const SAYS_SENSITIVE = /If one of your answers were left out or changed, your interest here could look different\./;
const SAYS_CHANGE = /A changed answer could still change this result\./;
const WARNS = new RegExp(`${SAYS_SENSITIVE.source}|${SAYS_CHANGE.source}|only one answer`);
/** Is there one change of one answer after which the area itself looks different? */
const canLookDifferent = (s: string): boolean => changes(s).some((c) => targetStatus(answers(c)) !== targetStatus(answers(s)));

describe('T-09, M61-01: "how firm" says only what is true', () => {
  it('UI/UX Design: every set of one to three answers', () => {
    const report = (s: string): AdaptiveReport => withAnswers({ visual_interaction_design: answers(s) });
    for (const [view, read] of VIEWS) {
      const shown = new Map(SETS.map((s) => [s, read(report(s)).careers.get('UI/UX Design')!]));
      for (const [s, { group, text }] of shown) {
        const at = `${view} ${s}`;
        expect(text, at).not.toMatch(/not dependent on any/i);
        const same = without(s).every((r) => r !== '' && targetStatus(answers(r)) === targetStatus(answers(s)));
        if (SAYS_STABLE.test(text)) expect(same, at).toBe(true);
        if (SAYS_SENSITIVE.test(text)) expect([same, canLookDifferent(s)], at).toEqual([false, true]);
        const moves = changes(s).some((c) => shown.get(c)!.group !== group);
        if (SAYS_CHANGE.test(text)) expect(moves, at).toBe(true);
        // A leading career that one changed answer would remove from the leading groups must say so.
        if (isLead(group) && changes(s).some((c) => !isLead(shown.get(c)!.group))) expect(text, at).toMatch(WARNS);
      }
      expect(shown.get('HH')!.text, view).toMatch(SAYS_STABLE);
      expect(shown.get('HHM')!.text, view).toMatch(SAYS_SENSITIVE);
    }
  });

  it('Full Stack Engineer: every pair of answer sets in its two areas', () => {
    const shown = new Map<string, { group: string; text: string }>(MULTISETS.flatMap((f) => MULTISETS.map((b) => [`${f}|${b}`, page(withAnswers({ ui_frontend: answers(f), server_apis: answers(b) })).careers.get('Full Stack Engineer')!] as const)));
    const key = (f: string, b: string): string => [f, b].map((s) => [...s].sort().join('')).join('|');
    for (const [k, { group, text }] of shown) {
      const [f, b] = k.split('|') as [string, string];
      expect(text, k).not.toMatch(/not dependent on any/i);
      const same = [f, b].every((s) => without(s).every((r) => r !== '' && targetStatus(answers(r)) === targetStatus(answers(s))));
      if (SAYS_STABLE.test(text)) expect(same, k).toBe(true);
      if (SAYS_SENSITIVE.test(text)) expect([same, canLookDifferent(f) || canLookDifferent(b)], k).toEqual([false, true]);
      if (SAYS_CHANGE.test(text)) expect([...changes(f).map((c) => key(c, b)), ...changes(b).map((c) => key(f, c))].some((c) => shown.get(c)!.group !== group), k).toBe(true);
      if (isLead(group)) expect(text, k).toMatch(WARNS);
      // M63: "single answer" may not sound as if the whole career rested on one answer when its other area has more.
      if (/Based on a single answer\./.test(text)) expect(f.length + b.length, k).toBe(1);
      if (/Based on a single answer/.test(text)) expect(Math.min(f.length, b.length), k).toBe(1);
      if (Math.min(f.length, b.length) === 1 && ['early_signs', 'possible_alternative'].includes(group)) expect(text, k).toContain('Based on a single answer in at least one core area.');
    }
  }, 20_000);

  it('whole sessions: one changed answer takes the career out of the leading groups, and the page had said that it could', () => {
    for (const [area, career] of [['security_defense', 'Cybersecurity'], ['visual_interaction_design', 'UI/UX Design'], ['data_pipelines', 'Data Engineer']] as const) {
      for (const seed of ['a', 'b', 'c']) {
        const steady = interestRespondent({ [area]: 5 });
        const before = runSynthetic(engineFor(seed), 'before', steady);
        const last = before.snapshot.log.filter((r) => before.snapshot.trace.some((t) => t.itemId === r.itemId && t.targetId === area && t.stage !== 'report_only')).at(-1)!;
        const after = runSynthetic(engineFor(seed), 'after', (item, n, allow) => (item.id === last.itemId ? { itemId: item.id, status: 'answered', category: 1 } : steady(item, n, allow)));
        const [was, is] = [page(before.report).careers.get(career)!, page(after.report).careers.get(career)!];
        expect(was.group).toBe('leading_stronger');
        expect(is.group).toBe('possible_alternative');
        expect(was.text).toMatch(SAYS_CHANGE);
      }
    }
  });
});

/** Every "cannot tell them apart" or "appear together" names only careers under the same heading. */
function expectSharedClaimsTrue(report: AdaptiveReport, at: string): void {
  for (const [view, read] of VIEWS) {
    const { careers, text } = read(report);
    for (const [name, { group, text: own }] of careers) {
      const claim = own.match(/(?:Uses the same answers as (.*?), so|Shares answers with: (.*?) - the same answers decide these, so) this version cannot tell them apart/);
      for (const other of (claim?.[1] ?? claim?.[2])?.split(', ') ?? []) expect(careers.get(other)?.group, `${at}, ${view}: ${name} and ${other}`).toBe(group);
    }
    // M63: Frontend and Backend share nothing with each other, so "they use the same answers" is wrong for all three.
    expect(text, `${at}, ${view}`).not.toMatch(/because they use the same answers/);
    const share = (a: string, b: string): boolean => {
      const core = (n: string): string[] => report.careers.find((c) => c.name === n)!.coreEvidence.map((e) => e.targetId);
      return core(a).some((d) => core(b).includes(d));
    };
    for (const [, before, claim] of text.matchAll(/(.{0,200}?) (?:appear together|are in the leading group together|are early signs together)\. (.+? shares? answers.*?), so/g)) {
      const namesIn = (t: string): string[] => [...careers.keys()].filter((n) => t.includes(n));
      const named = namesIn(before!.slice(-90));
      expect(named.length, at).toBeGreaterThan(1);
      expect(new Set(named.map((n) => careers.get(n)!.group)).size, `${at}, ${view}: ${named.join(', ')}`).toBe(1);
      expect(namesIn(claim!).sort(), `${at}, ${view}`).toEqual([...named].sort());
      const [one, others] = claim!.split(' shares answers with ');
      if (others !== undefined) for (const n of namesIn(others)) expect(share(one!, n), `${at}, ${view}: ${one} and ${n}`).toBe(true);
      else for (const a of named) for (const b of named) expect(share(a, b), `${at}, ${view}: ${a} and ${b}`).toBe(true);
    }
  }
}

describe('T-11, M61-02: "cannot tell them apart" only for careers in the same group', () => {
  it.each([
    ['only Frontend', { ui_frontend: 5 }, 'Frontend Engineer', 'Backend Engineer'],
    ['only Backend', { server_apis: 5 }, 'Backend Engineer', 'Frontend Engineer'],
  ])('%s: Full Stack stands elsewhere, and the reason is given', (_name, likes, liked, other) => {
    const report = run(interestRespondent(likes));
    expectSharedClaimsTrue(report, _name);
    for (const [view, read] of VIEWS) {
      const { careers } = read(report);
      expect(careers.get('Full Stack Engineer')!.group, view).not.toBe(careers.get(liked)!.group);
      expect(careers.get(liked)!.text, view).not.toContain('cannot tell them apart');
      expect(careers.get(liked)!.text, view).toMatch(/Shares the interest area "[^"]+" with Full Stack Engineer\. They are in different groups because Full Stack Engineer also depends on "[^"]+"\./);
      expect(careers.get('Full Stack Engineer')!.text, view).toMatch(new RegExp(`Shares the interest area "[^"]+" with ${liked}\\. They are in different groups because Full Stack Engineer also depends on "[^"]+"\\.`));
      // Full Stack and the area that was not liked really do stand together, so that uncertainty stays visible.
      expect(careers.get(other)!.text, view).toContain('cannot tell them apart');
    }
  });

  it('both liked: the three careers lead together, and the page still says that it cannot separate them', () => {
    const report = run(interestRespondent({ ui_frontend: 5, server_apis: 5 }));
    expectSharedClaimsTrue(report, 'both');
    for (const [view, read] of VIEWS) {
      const { careers, text } = read(report);
      expect(new Set(['Frontend Engineer', 'Backend Engineer', 'Full Stack Engineer'].map((n) => careers.get(n)!.group)).size, view).toBe(1);
      expect(careers.get('Full Stack Engineer')!.text, view).toContain('cannot tell them apart');
      expect(text, view).toMatch(/Full Stack Engineer (appear|are in the leading group) together\. Full Stack Engineer shares answers with Backend Engineer and Frontend Engineer, so this version cannot separate it from them\./);
    }
  });

  it('every combination of results in the two areas, with early signs and different leading groups', () => {
    const kinds = ['', 'H', 'HH', 'HM', 'M', 'L', 'HL'];
    for (const f of kinds) for (const b of kinds) expectSharedClaimsTrue(withAnswers({ ui_frontend: answers(f), server_apis: answers(b) }), `${f}|${b}`);
  });

  it('M63: two careers together are named as a pair', () => {
    // Backend rests on one answer, so Backend and Full Stack are early signs, while Frontend leads.
    const report = withAnswers({ ui_frontend: answers('HH'), server_apis: answers('H') });
    expect(page(report).text).toContain('Backend Engineer, Full Stack Engineer appear together. Backend Engineer and Full Stack Engineer share answers, so this version cannot separate them further.');
    expect(terminal(report).text).toContain('Backend Engineer, Full Stack Engineer are early signs together. Backend Engineer and Full Stack Engineer share answers, so this version cannot separate them further.');
  });

  it('also when no direction is suggested', () => {
    const report = run(interestRespondent({}, 5, 5));
    expect(report.quality.mayShowLeadingDirections).toBe(false);
    expectSharedClaimsTrue(report, 'all high');
  });
});

/** "Point elsewhere" is allowed exactly when some direction is shown as leading. */
function expectElsewhereTrue(report: AdaptiveReport, at: string): void {
  for (const [view, read] of VIEWS) {
    const { careers, text } = read(report);
    const leads = [...careers.values()].some((c) => isLead(c.group));
    if (/Your current answers point elsewhere/.test(text)) expect(leads, `${at}, ${view}`).toBe(true);
    if (leads && report.careers.some((c) => c.band === 'less_reflected')) expect(text, `${at}, ${view}`).toContain('Your current answers point elsewhere');
  }
}

describe('T-12, M61-03: "point elsewhere" only when something leads', () => {
  const NOTHING_LEADS = 'Lower current interest, and no direction stands out yet';

  it('one area in the middle, the rest low', () => {
    const report = run(interestRespondent({ visual_interaction_design: 3 }));
    expect(report.uniformPattern).toBeNull();
    expectElsewhereTrue(report, 'one middle');
    for (const [view, read] of VIEWS) {
      expect(read(report).text, view).toContain(NOTHING_LEADS);
      expect(read(report).careers.get('Cybersecurity')!.group, view).toMatch(/^less_reflected$|LESS REFLECTED/);
    }
  });

  it('a mixed area, an early sign, or a withheld suggestion is not a leading direction', () => {
    const cases = {
      'one mixed area': withAnswers({ visual_interaction_design: answers('HL') }, answers('LL')),
      'one early sign': withAnswers({ visual_interaction_design: answers('H') }, answers('LL')),
      withheld: run((item, n, allow) => {
        const r = interestRespondent({}, 1)(item, n, allow);
        return r !== 'quit' && item.channel === 'domain' ? { itemId: item.id, status: 'answered', category: n % 2 === 0 ? 1 : 5 } : r;
      }),
    };
    expect(cases.withheld.quality.mayShowLeadingDirections).toBe(false);
    for (const [at, report] of Object.entries(cases)) {
      expect(report.careers.some((c) => c.band === 'less_reflected'), at).toBe(true);
      expectElsewhereTrue(report, at);
      for (const [view, read] of VIEWS) expect(read(report).text, `${at}, ${view}`).toContain(NOTHING_LEADS);
    }
  });

  it('empty results: nothing asked, or everything skipped', () => {
    const none = buildAdaptiveReport(engine, replaySession(engine, []), 'stopped_early');
    const skipped = run((item) => ({ itemId: item.id, status: 'skipped' }));
    for (const [at, report] of Object.entries({ none, skipped })) {
      expectElsewhereTrue(report, at);
      expectSharedClaimsTrue(report, at);
      for (const [view, read] of VIEWS) {
        const { careers, text } = read(report);
        expect(text, `${at}, ${view}`).not.toMatch(/point elsewhere|in different groups/);
        for (const c of careers.values()) expect(c.text, `${at}, ${view}`).not.toMatch(SAYS_STABLE);
      }
    }
  });

  it('two equal interests lead together: then "elsewhere" is right, and the wording stays', () => {
    const report = run(interestRespondent({ security_defense: 5, visual_interaction_design: 5 }));
    expectElsewhereTrue(report, 'tied');
    expect(page(report).careers.get('Cybersecurity')!.group).toBe(page(report).careers.get('UI/UX Design')!.group);
    expect(page(report).text).toContain('Your current answers point elsewhere');
  });
});

it('40 random sessions: the claims about shared answers and "elsewhere" hold on the page and in the terminal', () => {
  for (let n = 0; n < 40; n += 1) {
    const report = run(randomRespondent(`m62-${n}`), `m62-${n}`);
    expectSharedClaimsTrue(report, `random ${n}`);
    expectElsewhereTrue(report, `random ${n}`);
  }
}, 20_000);

describe('notes and marks of the areas', () => {
  const area = (html: string, name: string): string => html.match(new RegExp(`<li><span class="dt-mark[^>]*></span><span><strong>${name}</strong>.*?</li>`))![0];
  const nameOf = (id: string): string => engine.model.config.domains.find((d) => d.id === id)!.name.replace('&', '&amp;');

  it('T-04: opposite answers and merely uneven answers get different notes', () => {
    const seen = new Map<string, number>();
    const report = run((item, n, allow) => {
      const pair = item.channel !== 'domain' ? undefined : ({ security_defense: [1, 5], visual_interaction_design: [2, 4] } as Record<string, number[]>)[item.targetId ?? ''];
      if (pair === undefined) return interestRespondent({}, 3)(item, n, allow);
      const k = seen.get(item.targetId!) ?? 0;
      seen.set(item.targetId!, k + 1);
      return { itemId: item.id, status: 'answered', category: pair[k % 2]! };
    });
    const { html } = page(report);
    expect(area(html, nameOf('security_defense'))).toContain('Your answers about this area pointed in opposite directions');
    expect(area(html, nameOf('visual_interaction_design'))).toContain('You rated some activities here much higher than others');
  });

  it('T-05: each of the ten kinds of result gets its own mark', () => {
    const wanted: readonly (readonly [TargetCounts, string])[] = [
      [answers('H'), 'higher'], [answers('HM'), 'higher'], [answers('M'), 'middle'], [answers('L'), 'lower'], [answers('LM'), 'lower'], [answers('HL'), 'mixed'],
      [{ ...EMPTY_COUNTS, U: 1 }, 'none'], [{ ...EMPTY_COUNTS, S: 1 }, 'none'], [{ ...EMPTY_COUNTS, exhausted: true }, 'none'], [EMPTY_COUNTS, 'none'],
    ];
    expect(new Set(wanted.map(([c]) => targetStatus(c))).size).toBe(10);
    const ids = engine.model.domainIds.slice(0, 10);
    const { html } = page(withAnswers(Object.fromEntries(ids.map((id, i) => [id, wanted[i]![0]]))));
    ids.forEach((id, i) => expect(area(html, nameOf(id)), targetStatus(wanted[i]![0])).toContain(`class="dt-mark dt-mark-${wanted[i]![1]}"`));
  });
});
