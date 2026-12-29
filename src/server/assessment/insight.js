/**
 * What a student's answers say after each stage. SERVER ONLY.
 *
 * Nothing here is scored. The engine always gives the same questions and the same report for the same seed and answers, so
 * an insight is the engine's own report on the answers up to the end of a stage. This file only picks from it: every name,
 * status, reason and heading is the engine's, and counts are plain counts of answers.
 *
 * During a survey the insights are worked out from the saved answers. That needs the same questions, rules and engine
 * code, and in student mode also approvals that are valid today. So when the survey ends they are saved with its result
 * (allInsights) and stay as the student saw them, whatever changes later.
 */
import { createAdaptiveEngine, replaySession } from '../../v2/adaptive/engine.ts';
import { buildAdaptiveReport } from '../../v2/adaptive/report.ts';
import { questionView } from '../../v2/server/questionView.ts';
import { buildResultView } from '../../v2/server/resultView.ts';
import { leadingGroups } from '../../lib/result.js';

export const STAGES = [1, 2, 3, 4, 5];
/** Before this stage the student sees no career direction, and none is sent to the browser. */
export const FIRST_DIRECTIONS_STAGE = 3;
/** The form of the saved insights. Raise it when a field that the page needs changes, and keep the page able to read the older form. */
export const INSIGHTS_FORMAT = 1;

const LIKED = ['high', 'leaning_high'];
const DISLIKED = ['low', 'leaning_low'];
const unanswered = (target) => target.answered === 0;
const wasAsked = (target) => target.answered + target.skipped + target.notTriedYet > 0;
const names = (targets) => targets.map(({ name }) => name);
/** Some names hold a comma themselves. */
const quoted = (targets) => names(targets).map((name) => `"${name}"`).join(', ');
const withCount = ({ statusText, answered }) => (answered === 0 ? statusText : `${statusText} (${answered} ${answered === 1 ? 'answer' : 'answers'})`);
/** The parts of the engine's view that have an answer. */
const withAnswers = (entries) => entries.filter(({ answers }) => answers > 0);

/** The replay of one attempt, and where each stage begins and ends in it. */
function replay({ model, policy }, { seed, answers }) {
  const engine = createAdaptiveEngine(model, policy, seed);
  const after = (count) => replaySession(engine, answers.slice(0, count));
  const { trace, next } = after(answers.length);
  /** The stage of the question now on screen. The engine's closing questions come after stage 5, and so does the end. */
  const current = next.kind === 'present' && next.stage !== 'report_only' ? next.stage : STAGES.length + 1;
  const stages = STAGES.map((stage) => {
    const start = trace.findIndex((entry) => entry.stage === stage);
    const questions = trace.filter((entry) => entry.stage === stage).length;
    // A stage may have no question at all. Then the survey went past it, and it has nothing to show.
    const status = stage >= current ? 'open' : questions === 0 ? 'skipped' : 'completed';
    return { stage, status, title: questions === 0 ? null : questionView(engine, after(start)).stageTitle, end: start + questions };
  });
  return { engine, after, stages };
}

/** For the student's own list of stages: which ones are completed, and which the survey left out. */
export const stageList = (setup, attempt) => replay(setup, attempt).stages.map(({ stage, status, title }) => ({ stage, status, title }));

/**
 * The stage that the answer at `position` completed, or null. It is null at the end of the survey, where the final result
 * comes next. A repeated answer gives the same reply as the first time.
 */
export function completedStage({ model, policy }, { seed, answers }, position) {
  const { trace, next } = replaySession(createAdaptiveEngine(model, policy, seed), answers.slice(0, position + 1));
  const { stage } = trace.at(-1);
  return next.kind === 'present' && stage !== 'report_only' && next.stage !== stage ? stage : null;
}

function firstImpressions(report, view) {
  const [asked, later] = [report.domains.filter(wasAsked), report.domains.filter((area) => !wasAsked(area))];
  return {
    kind: 'interests',
    drawnTo: names(report.domains.filter(({ status }) => LIKED.includes(status))),
    discovered: withAnswers(view.areas),
    observations: observations(asked, later, report.domains.length, 'kinds of work'),
  };
}

function thinkingAndWork(report, view) {
  const style = [...report.constructs, ...report.facets];
  const [asked, later] = [style.filter(wasAsked), style.filter((topic) => !wasAsked(topic))];
  return {
    kind: 'style',
    thinking: withAnswers(view.thinking),
    workStyle: withAnswers(view.workStyle),
    strengths: names(report.constructs.filter(({ status }) => LIKED.includes(status))),
    observations: observations(asked, later, style.length, 'thinking and work-style topics'),
  };
}

/** Facts about the answers, without a judgement. `asked` and `later` divide the `total` topics of one kind. */
function observations(asked, later, total, topics) {
  const answered = asked.filter((target) => !unanswered(target));
  const skipped = asked.filter((target) => unanswered(target) && target.skipped > 0);
  const notTried = asked.filter((target) => unanswered(target) && target.skipped === 0);
  return [
    `You have answered questions about ${answered.length} of the ${total} ${topics} so far.`,
    answered.length > 0 && answered.every((target) => target.answered === 1) && 'Each one rests on a single answer, so this is a first impression.',
    skipped.length > 0 && `Skipped: ${quoted(skipped)}. This is never counted against you.`,
    notTried.length > 0 && `Not tried yet: ${quoted(notTried)}. This is never counted against you.`,
    later.length > 0 && `Not asked yet: ${quoted(later)}.`,
  ].filter(Boolean);
}

/** One direction the engine puts forward, with everything that speaks for it, is missing, or points another way. */
function direction(report, view, career, group) {
  const entry = report.careers.find(({ careerId }) => careerId === career.id);
  const noteOf = new Map(view.areas.map(({ name, note }) => [name, note]));
  const topic = (kind) => (target) => ({ kind, name: target.name, text: withCount(target) });
  const side = (text) => ({ facetName, careerPole }) => ({ kind: 'Work style', name: facetName, text: text(careerPole) });
  const all = [...entry.coreEvidence, ...entry.supportingEvidence];
  const relation = (...relations) => entry.workStyle.filter((note) => relations.includes(note.relation));
  return {
    id: career.id,
    name: career.name,
    description: career.description,
    strength: group.title,
    // The core areas alone decide that a direction appears. The rest is context.
    reasons: career.reasons,
    howFirm: career.howFirm,
    supports: [
      ...entry.supportingEvidence.filter(({ status }) => LIKED.includes(status)).map(topic('Related interest')),
      ...entry.thinking.filter(({ status }) => LIKED.includes(status)).map(topic('Thinking')),
      ...relation('matches').map(side((pole) => `leans towards "${pole}", as this direction does`)),
    ],
    missing: [
      ...all.filter(unanswered).map(topic('Interest')),
      ...entry.thinking.filter(unanswered).map(topic('Thinking')),
      ...relation('no_evidence').map(side(() => 'no answers yet')),
    ],
    contradicts: [
      ...all.filter(({ mixed }) => mixed).map((target) => ({ kind: 'Interest', name: target.name, text: noteOf.get(target.name) })),
      ...all.filter(({ status }) => DISLIKED.includes(status)).map(topic('Interest')),
      ...entry.thinking.filter(({ status }) => DISLIKED.includes(status)).map(topic('Thinking')),
      ...relation('opposite').map(side((pole) => `this direction leans towards "${pole}", and your answers lean the other way`)),
    ],
  };
}

const suggested = (view) => (view.suggestsDirections ? leadingGroups(view).flatMap((group) => group.careers.map((career) => ({ career, group }))) : []);

/** What came forward or stepped back since the earlier insight, in the engine's groups. */
function changes(before, now, since) {
  const [had, has] = [suggested(before), suggested(now)].map((list) => list.map(({ career }) => career));
  const gone = (career) => !has.some(({ id }) => id === career.id);
  return {
    since,
    added: names(has.filter(({ id }) => !had.some((career) => career.id === id))),
    removed: had.filter(gone).map(({ id, name }) => ({ name, now: now.groups.find((group) => group.careers.some((career) => career.id === id)).title })),
    kept: names(had.filter((career) => !gone(career))),
  };
}

function directions(report, view, earlier) {
  const list = suggested(view);
  const early = view.groups.find(({ id }) => id === 'early_signs');
  return {
    kind: 'directions',
    directions: list.map(({ career, group }) => direction(report, view, career, group)),
    sharedAnswers: list.length > 0 ? view.sharedAnswers : [],
    // "Early signs" rest on one answer in a core area. The engine never puts them forward as a direction.
    earlySigns: early ? { meaning: early.meaning, careers: early.careers.map(({ id, name }) => ({ id, name })) } : null,
    // The engine's own words on how firm the directions are, or on why it holds them back.
    headline: list.length > 0 || !view.suggestsDirections ? view.headline : null,
    missing: report.domains.filter(unanswered).map(({ name, statusText }) => ({ name, text: statusText })),
    oneAnswer: names(report.domains.filter(({ answered }) => answered === 1)),
    contradictory: view.areas.filter(({ level }) => level === 'mixed').map(({ name, note }) => ({ name, text: note })),
    changes: earlier ? changes(earlier.view, view, earlier.stage) : null,
  };
}

/**
 * The insight of one completed stage, or null if that stage is not completed or had no questions. It always shows what was
 * known at the end of that stage, also when it is opened later.
 */
export function readStage(setup, attempt, stage) {
  const { engine, after, stages } = replay(setup, attempt);
  const at = stages.find((entry) => entry.stage === stage && entry.status === 'completed');
  if (!at) return null;
  const read = (end) => {
    const snapshot = after(end);
    // "Stopped early" only says that the survey was not over at this point.
    const report = buildAdaptiveReport(engine, snapshot, 'stopped_early');
    return { snapshot, report, view: buildResultView(report, setup.mode) };
  };
  const { snapshot, report, view } = read(at.end);
  const previous = stages.findLast((entry) => entry.stage < stage && entry.stage >= FIRST_DIRECTIONS_STAGE && entry.status === 'completed');
  const next = questionView(engine, snapshot);
  const isClosing = next?.stage > STAGES.length;
  return {
    stage,
    title: at.title,
    answered: at.end,
    ...(stage === 1 ? firstImpressions(report, view)
      : stage === 2 ? thinkingAndWork(report, view)
        : directions(report, view, previous && { stage: previous.stage, view: read(previous.end).view })),
    // The stage that really came next, which may leave one out.
    next: next && {
      stage: isClosing ? null : next.stage,
      title: next.stageTitle,
      intro: next.stageIntro,
      leftOut: STAGES.filter((other) => other > stage && other < next.stage),
    },
  };
}

/** Everything that the insight pages show of a survey that has ended. It holds names and counts, never a question. */
export function allInsights(setup, attempt) {
  const stages = stageList(setup, attempt);
  const completed = stages.filter(({ status }) => status === 'completed');
  return { format: INSIGHTS_FORMAT, stages, byStage: Object.fromEntries(completed.map(({ stage }) => [stage, readStage(setup, attempt, stage)])) };
}
