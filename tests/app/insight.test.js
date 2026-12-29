/** The insight after each stage, compared with the engine alone on many invented students. No database. */
import { describe, expect, it } from 'vitest';
import { FINAL_BANK } from '../../src/server/assessment/engine.js';
import { allInsights, completedStage, FIRST_DIRECTIONS_STAGE, INSIGHTS_FORMAT, readStage, stageList, STAGES } from '../../src/server/assessment/insight.js';
import { createAdaptiveEngine, replaySession } from '../../src/v2/adaptive/engine.ts';
import { buildItemModel } from '../../src/v2/adaptive/items.ts';
import { devDraftPolicy } from '../../src/v2/adaptive/policy.ts';
import { buildAdaptiveReport } from '../../src/v2/adaptive/report.ts';
import { interestRespondent, randomRespondent, runSynthetic, syntheticProfiles } from '../../src/v2/adaptive/simulation.ts';
import { createCareerConfig } from '../../src/v2/content/careerConfig.ts';
import { buildResultView } from '../../src/v2/server/resultView.ts';

const { model } = buildItemModel(createCareerConfig(), FINAL_BANK.questions);
const setup = { model, policy: devDraftPolicy(), mode: 'demonstration' };
const CAREERS = createCareerConfig().careers.map(({ name }) => name);

const students = Object.fromEntries(syntheticProfiles().map(({ id, respondent }) => [id, respondent]));
students['likes-visual'] = interestRespondent({ ui_frontend: 5, visual_interaction_design: 5, mobile_apps: 4 });
for (let i = 0; i < 12; i++) students[`random-${i}`] = randomRespondent(`r${i}`, 0.1, 0.1);

/** One survey, answered to the end or until the student stops. */
function survey(name, seed = `${name}-seed`) {
  const engine = createAdaptiveEngine(setup.model, setup.policy, seed);
  const { snapshot } = runSynthetic(engine, name, students[name]);
  const stages = snapshot.trace.map(({ stage }) => stage);
  return { name, engine, seed, answers: snapshot.log, stages, end: (stage) => stages.lastIndexOf(stage) + 1 };
}
const surveys = Object.keys(students).flatMap((name) => ['a', 'b', 'c'].map((seed) => survey(name, `${name}-${seed}`)));
/** What the engine says by itself about the answers up to the end of a stage. */
const engineView = ({ engine, answers }, end) => buildResultView(buildAdaptiveReport(engine, replaySession(engine, answers.slice(0, end)), 'stopped_early'), 'demonstration');
const leadingOf = (view) => (view.suggestsDirections ? view.groups.filter(({ id }) => id.startsWith('leading_')).flatMap(({ careers }) => careers.map(({ name }) => name)) : []);
/** Every insight of every survey. */
const insights = surveys.flatMap((one) => STAGES.map((stage) => ({ one, stage, insight: readStage(setup, one, stage) })).filter(({ insight }) => insight));
const known = createCareerConfig();
const TOPICS = new Set([...known.domains, ...known.constructs, ...known.facets].map(({ name }) => name));

describe('when an insight appears', () => {
  it('after exactly the answer that completes a stage, for every transition', () => {
    const transitions = new Set();
    for (const { seed, answers, stages } of surveys) {
      answers.forEach((_, i) => {
        const [now, next] = [stages[i], stages[i + 1]];
        const isLastOfStage = next !== undefined && next !== now;
        // The survey may already be further when a lost reply is asked for again.
        for (const saved of [answers.slice(0, i + 1), answers]) if (i + 1 < answers.length) expect(completedStage(setup, { seed, answers: saved }, i)).toBe(isLastOfStage ? now : null);
        if (isLastOfStage) transitions.add(`${now} > ${next}`);
      });
    }
    expect([...transitions].sort()).toEqual(['1 > 2', '2 > 3', '3 > 4', '3 > 5', '4 > 5', '5 > report_only']);
  }, 30_000);

  it('never at the end of the survey, where the result comes next', () => {
    for (const { name, seed, answers } of surveys) if (name !== 'stops-after-12') expect(completedStage(setup, { seed, answers }, answers.length - 1)).toBeNull();
  });

  it('follows the stages of each survey, which differ in length', () => {
    const lengths = surveys.map(({ stages }) => STAGES.map((stage) => stages.filter((other) => other === stage).length).join());
    expect(new Set(lengths).size).toBeGreaterThan(5);
    for (const { one, stage, insight } of insights) expect(insight.answered).toBe(one.end(stage));
  });

  it('a stage without questions is left out, and the next insight compares with the stage before it', () => {
    const one = survey('all-middle');
    expect(one.stages).not.toContain(4);
    expect(stageList(setup, one).map(({ status }) => status)).toEqual(['completed', 'completed', 'completed', 'skipped', 'completed']);
    expect(readStage(setup, one, 4)).toBeNull();
    expect(readStage(setup, one, 3).next).toMatchObject({ stage: 5, leftOut: [4] });
    expect(readStage(setup, one, 5)).toMatchObject({ changes: { since: 3 }, next: { stage: null, leftOut: [] } });
  });

  it('only completed stages have one when the survey stops early', () => {
    const { seed, answers } = survey('likes-visual');
    const completed = (count) => stageList(setup, { seed, answers: answers.slice(0, count) }).filter(({ status }) => status === 'completed').map(({ stage }) => stage);
    expect([0, 1, 9, 10, 11, 19, 20, 29, 30].map(completed)).toEqual([[], [], [], [1], [1], [1], [1, 2], [1, 2], [1, 2, 3]]);
    expect(readStage(setup, { seed, answers: answers.slice(0, 12) }, 2)).toBeNull();
    expect(readStage(setup, { seed, answers: [] }, 1)).toBeNull();
  });

  it('it stays the same when it is opened again later', () => {
    for (const { one, stage, insight } of insights) expect(readStage(setup, { seed: one.seed, answers: one.answers.slice(0, one.end(stage)) }, stage)).toEqual(insight);
  });
});

describe('stages 1 and 2', () => {
  const early = insights.filter(({ stage }) => stage < FIRST_DIRECTIONS_STAGE);

  it('send no career and no career evidence to the browser', () => {
    expect(early.length).toBeGreaterThan(100);
    for (const { insight } of early) {
      const text = JSON.stringify(insight);
      for (const name of CAREERS) expect(text).not.toContain(name);
      expect(Object.keys(insight).sort()).toEqual(insight.stage === 1
        ? ['answered', 'discovered', 'drawnTo', 'kind', 'next', 'observations', 'stage', 'title']
        : ['answered', 'kind', 'next', 'observations', 'stage', 'strengths', 'thinking', 'title', 'workStyle']);
    }
  });

  it("show the engine's own status of each topic with an answer", () => {
    for (const { one, insight } of early) {
      const view = engineView(one, insight.answered);
      const answered = (entries) => entries.filter(({ answers }) => answers > 0);
      if (insight.stage === 1) {
        expect(insight.discovered).toEqual(answered(view.areas));
        expect(insight.drawnTo).toEqual(view.areas.filter(({ level }) => level === 'higher').map(({ name }) => name));
      } else {
        expect([insight.thinking, insight.workStyle]).toEqual([answered(view.thinking), answered(view.workStyle)]);
        expect(insight.strengths).toEqual(view.thinking.filter(({ level }) => level === 'higher').map(({ name }) => name));
      }
    }
  });

  it('say plainly what was skipped, not tried or not asked', () => {
    const skipped = readStage(setup, survey('all-skip'), 1);
    expect(skipped).toMatchObject({ drawnTo: [], discovered: [] });
    expect(skipped.observations[0]).toBe('You have answered questions about 0 of the 15 kinds of work so far.');
    expect(skipped.observations[1]).toMatch(/^Skipped: ("[^"]+"(, )?){10}\. This is never counted against you\.$/);
    expect(readStage(setup, survey('all-not-tried'), 1).observations[1]).toMatch(/^Not tried yet: /);
    const liked = readStage(setup, survey('likes-visual'), 1);
    expect(liked.observations).toContain('Each one rests on a single answer, so this is a first impression.');
    expect(liked.observations.at(-1)).toMatch(/^Not asked yet: ("[^"]+"(, )?){5}\.$/);
  });
});

describe('stage 3 and later', () => {
  const later = insights.filter(({ stage }) => stage >= FIRST_DIRECTIONS_STAGE);

  it('put forward exactly the directions that the engine puts forward, for its reasons', () => {
    let [withDirections, withheld] = [0, 0];
    for (const { one, insight } of later) {
      const view = engineView(one, insight.answered);
      expect(insight.directions.map(({ name }) => name)).toEqual(leadingOf(view));
      const careers = view.groups.flatMap((group) => group.careers.map((career) => ({ ...career, title: group.title })));
      for (const { name, reasons, howFirm, strength } of insight.directions) expect({ reasons, howFirm, title: strength }).toEqual((({ reasons, howFirm, title }) => ({ reasons, howFirm, title }))(careers.find((career) => career.name === name)));
      if (insight.directions.length > 0) withDirections++;
      if (!view.suggestsDirections) {
        withheld++;
        expect(insight).toMatchObject({ directions: [], earlySigns: null, sharedAnswers: [], headline: view.headline });
        expect(insight.headline.title).not.toBe('');
      }
      const early = view.groups.find(({ id }) => id === 'early_signs')?.careers.map(({ name }) => name) ?? [];
      expect(insight.earlySigns?.careers.map(({ name }) => name) ?? []).toEqual(early);
    }
    expect(withDirections).toBeGreaterThan(20);
    expect(withheld).toBeGreaterThan(20);
  });

  it('sort the evidence of each direction as the engine reports it, and name only real topics', () => {
    const count = { supports: 0, missing: 0, contradicts: 0 };
    for (const { one, insight } of later) {
      const { careers } = buildAdaptiveReport(one.engine, replaySession(one.engine, one.answers.slice(0, insight.answered)), 'stopped_early');
      for (const direction of insight.directions) {
        const entry = careers.find(({ careerId }) => careerId === direction.id);
        const targets = [...entry.coreEvidence, ...entry.supportingEvidence, ...entry.thinking];
        const by = (...statuses) => targets.filter(({ status }) => statuses.includes(status)).map(({ name }) => name);
        const style = (relation) => entry.workStyle.filter((note) => note.relation === relation).map(({ facetName }) => facetName);
        const shown = Object.fromEntries(Object.keys(count).map((key) => [key, direction[key].map(({ name }) => name).sort()]));
        const core = new Set(entry.coreEvidence.map(({ name }) => name));
        expect(shown.supports).toEqual([...by('high', 'leaning_high').filter((name) => !core.has(name)), ...style('matches')].sort());
        expect(shown.missing).toEqual([...targets.filter(({ answered }) => answered === 0).map(({ name }) => name), ...style('no_evidence')].sort());
        expect(shown.contradicts.filter((name) => !by('mixed').includes(name))).toEqual([...by('low', 'leaning_low'), ...style('opposite')].sort());
        for (const key of Object.keys(count)) {
          count[key] += direction[key].length;
          for (const { name, text } of direction[key]) expect([TOPICS.has(name), typeof text === 'string' && text !== '']).toEqual([true, true]);
        }
      }
    }
    for (const total of Object.values(count)) expect(total).toBeGreaterThan(10);
  });

  it('say which directions came forward or stepped back since the last insight', () => {
    const total = { added: 0, removed: 0, kept: 0 };
    for (const { one, insight } of later) {
      if (insight.stage === FIRST_DIRECTIONS_STAGE) {
        expect(insight.changes).toBeNull();
        continue;
      }
      const { since, added, removed, kept } = insight.changes;
      expect(since).toBe(one.stages.includes(4) && insight.stage === 5 ? 4 : 3);
      const [before, now] = [engineView(one, one.end(since)), engineView(one, insight.answered)];
      const [had, has] = [leadingOf(before), leadingOf(now)];
      expect(added).toEqual(has.filter((name) => !had.includes(name)));
      expect(kept).toEqual(had.filter((name) => has.includes(name)));
      expect(removed.map(({ name }) => name)).toEqual(had.filter((name) => !has.includes(name)));
      for (const { name, now: title } of removed) expect(now.groups.find((group) => group.careers.some((career) => career.name === name)).title).toBe(title);
      for (const key of Object.keys(total)) total[key] += insight.changes[key].length;
    }
    for (const count of Object.values(total)) expect(count).toBeGreaterThan(0);
  });

  it('too few answers: no direction, the reason, and everything that is missing', () => {
    for (const stage of [3, 5]) {
      const insight = readStage(setup, survey('all-skip'), stage);
      expect(insight).toMatchObject({ directions: [], earlySigns: null, headline: { title: 'Not enough answers to suggest a direction' } });
      expect(insight.missing).toHaveLength(15);
    }
  });

  it('answers that contradict each other: no direction, the reason, and the areas that disagree', () => {
    const insight = readStage(setup, survey('contradictory'), 5);
    expect(insight).toMatchObject({ directions: [], headline: { title: 'These answers cannot support a suggestion' } });
    expect(insight.contradictory.length).toBeGreaterThan(2);
    for (const { text } of insight.contradictory) expect(text).toMatch(/opposite directions|much higher than others/);
  });

  it('without a direction they never say that directions are still suggested', () => {
    const none = later.filter(({ insight }) => insight.directions.length === 0);
    expect(none.length).toBeGreaterThan(20);
    for (const { insight } of none) expect(insight.headline?.text ?? '').not.toMatch(/still suggested/);
  });
});

describe('the copy that is saved when a survey ends', () => {
  const copies = surveys.map((one) => ({ one, copy: allInsights(setup, one) }));

  it('is what the pages show, and is the same after a round through the database', () => {
    for (const { one, copy } of copies) {
      const saved = JSON.parse(JSON.stringify(copy));
      expect(saved.stages).toEqual(stageList(setup, one));
      for (const stage of STAGES) expect(saved.byStage[stage] ?? null).toEqual(readStage(setup, one, stage));
    }
  });

  it('holds no question text and stays small', () => {
    const texts = FINAL_BANK.questions.questions.flatMap(({ id, text }) => [id, JSON.stringify(text).slice(1, -1)]);
    for (const { copy } of copies) {
      const json = JSON.stringify(copy);
      expect(texts.filter((text) => json.includes(text))).toEqual([]);
      expect(json.length).toBeLessThan(40_000);
    }
  });

  /**
   * Saved copies are read for years. If this fails because a field changed its name, meaning or place, raise INSIGHTS_FORMAT
   * and keep the page able to read the older form. A new field that the page can do without needs only a new line here.
   */
  it('keeps the form that the pages read', () => {
    const fields = (value, path = '') => (Array.isArray(value) ? value.flatMap((entry) => fields(entry, `${path}[]`))
      : value !== null && typeof value === 'object' ? Object.entries(value).flatMap(([key, entry]) => fields(entry, `${path}.${key}`)) : [path]);
    const form = {};
    for (const { copy } of copies) for (const one of Object.values(copy.byStage)) for (const path of fields(one)) (form[one.kind] ??= new Set()).add(path);
    expect([INSIGHTS_FORMAT, ...Object.entries(form).map(([kind, paths]) => `${kind}: ${[...paths].sort().join(' ')}`)]).toEqual([
      1,
      'interests: .answered .discovered[].answers .discovered[].level .discovered[].name .discovered[].note .discovered[].statusText .drawnTo[] .kind .next.intro .next.stage .next.title .observations[] .stage .title',
      'style: .answered .kind .next.intro .next.stage .next.title .observations[] .stage .strengths[] .thinking[].answers .thinking[].level .thinking[].name .thinking[].note .thinking[].statusText .title .workStyle[].answers .workStyle[].level .workStyle[].name .workStyle[].note .workStyle[].statusText',
      'directions: .answered .changes .changes.added[] .changes.kept[] .changes.removed[].name .changes.removed[].now .changes.since .contradictory[].name .contradictory[].text .directions[].contradicts[].kind .directions[].contradicts[].name .directions[].contradicts[].text .directions[].description .directions[].howFirm[] .directions[].id .directions[].missing[].kind .directions[].missing[].name .directions[].missing[].text .directions[].name .directions[].reasons[] .directions[].strength .directions[].supports[].kind .directions[].supports[].name .directions[].supports[].text .earlySigns .earlySigns.careers[].id .earlySigns.careers[].name .earlySigns.meaning .headline .headline.findings[] .headline.text .headline.title .kind .missing[].name .missing[].text .next.intro .next.leftOut[] .next.stage .next.title .oneAnswer[] .sharedAnswers[] .stage .title',
    ]);
  });
});

it('no insight holds a question ID, a scoring key or the seed', () => {
  for (const { one, insight } of insights) {
    const text = JSON.stringify(insight);
    expect(text).not.toMatch(/itemId|targetId|careerId|policy|Hash|keyed|trace|score/i);
    expect(text).not.toContain(one.seed);
  }
});
