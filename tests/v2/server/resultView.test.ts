/** Mega missions 26-27: what the browser receives is honest and minimal. Sessions are SYNTHETIC. */
import { describe, expect, it } from 'vitest';
import { createAdaptiveEngine, replaySession } from '../../../src/v2/adaptive/engine.ts';
import { devDraftPolicy } from '../../../src/v2/adaptive/policy.ts';
import { buildAdaptiveReport, renderAdaptiveReport } from '../../../src/v2/adaptive/report.ts';
import type { ResultView } from '../../../src/v2/server/contracts.ts';
import { splitHeadline } from '../../../src/v2/server/resultView.ts';
import { hashToken } from '../../../src/v2/server/assessmentService.ts';
import { demoService, lastOption, MODEL, runToEnd, varied, type Pick } from './helpers.ts';

const PATTERNS: Record<string, Pick> = {
  varied,
  allHigh: lastOption,
  allLow: (q) => ({ status: 'answered', value: q.options[0]!.value }),
  allMiddle: (q) => ({ status: 'answered', value: q.options[Math.floor(q.options.length / 2)]!.value }),
  allSkipped: () => ({ status: 'skipped' }),
  oneInterest: (q) => ({ status: 'answered', value: /ui_frontend|visual/.test(q.itemId) ? q.options.at(-1)!.value : q.options[0]!.value }),
  zigzag: (q) => ({ status: 'answered', value: q.position % 2 === 0 ? q.options[0]!.value : q.options.at(-1)!.value }),
};
function session(pick: Pick): { result: ResultView; text: string } {
  const { service, store } = demoService();
  const { token } = service.createSession({ acknowledged: true });
  runToEnd(service, token, pick);
  const row = store.findByTokenHash(hashToken(token))!;
  const engine = createAdaptiveEngine(MODEL, devDraftPolicy(), row.seed);
  return { result: service.getResult(token), text: renderAdaptiveReport(buildAdaptiveReport(engine, replaySession(engine, row.answers), 'completed')) };
}

describe.each(Object.entries(PATTERNS))('result for the pattern "%s"', (_name, pick) => {
  const { result, text } = session(pick);
  const flat = JSON.stringify(result);

  it('shows all 16 directions exactly once, alphabetically within each group', () => {
    const names = result.groups.flatMap((g) => g.careers.map((c) => c.name));
    expect(names).toHaveLength(16);
    expect(new Set(names).size).toBe(16);
    for (const g of result.groups) expect(g.careers.map((c) => c.name)).toEqual(g.careers.map((c) => c.name).sort((a, b) => a.localeCompare(b)));
  });

  it('suggests a direction only when the terminal report does', () => {
    const leading = result.groups.filter((g) => g.id.startsWith('leading') || g.id === 'early_signs');
    expect(result.suggestsDirections).toBe(!text.includes('No direction is suggested from these answers'));
    if (!result.suggestsDirections) {
      expect(leading).toEqual([]);
      expect(result.headline).not.toBeNull();
    }
    for (const g of leading.filter((x) => x.id.startsWith('leading'))) for (const c of g.careers) expect(text).toContain(c.name);
  });

  it('contains no percentage, score, rank, hash, seed or internal key', () => {
    // One percentage is allowed: a plain fact about the answers themselves ("100% of your 47 rated answers used the same answer").
    const claims = flat.replace(/\d+% of your \d+ rated answers used the same answer/g, '');
    expect(claims.match(/.{0,40}(?:\d\s?%|\bscore|\brank(ed|ing)?\b|match(es)? you|best career|guarantee|confidence).{0,30}/i)?.[0]).toBeUndefined();
    expect(flat).not.toMatch(/"(seed|bankHash|policyHash|targetId|band|sensitivity|trace|keyedHigh)"/);
    expect(result.limitations).toMatch(/has not been validated with students/);
  });
});

describe('patterns that carry no information suggest nothing', () => {
  it.each(['allHigh', 'allLow', 'allMiddle', 'allSkipped'])('%s', (name) => {
    expect(session(PATTERNS[name]!).result.suggestsDirections).toBe(false);
  });
});

describe('question view', () => {
  it('sends only what is needed to answer: no target, key, group or review state', () => {
    const { service } = demoService();
    const { session: s } = service.createSession({ acknowledged: true });
    expect(Object.keys(s.question!).sort()).toEqual(['allowNotTriedYet', 'draft', 'itemId', 'kind', 'options', 'position', 'stage', 'stageIntro', 'stageTitle', 'text', 'why']);
    expect(s.question!.draft).toBe(true);
  });
});

it('headlines written for a terminal become a title and a text', () => {
  expect(splitHeadline('OVERALL: NO CLEAR PREFERENCE YET. You gave the same answers. So.')).toEqual({ title: 'No clear preference yet', text: 'You gave the same answers. So.' });
  expect(splitHeadline('HOW FIRM THESE RESULTS ARE: TENTATIVE. Directions are still suggested.').title).toBe('Tentative');
});
