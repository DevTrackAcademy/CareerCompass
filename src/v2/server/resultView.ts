/**
 * DevTrack V2 — the result the browser receives (mega mission 27).
 *
 * A projection of buildAdaptiveReport(): every group, status and count comes from there, and the rules for
 * what may be SUGGESTED are the same as in the terminal report (renderAdaptiveReport): suggestions are
 * withheld when the response-quality check says so, and single-answer results are "early signs".
 * No percentage, score, rank, hash or internal ID is included.
 */
import {
  BAND_MEANING,
  EARLY_SIGN_HEADING,
  EARLY_SIGN_MEANING,
  inseparableGroups,
  lessReflectedText,
  LIMITATIONS_PARAGRAPH,
  NEXT_STEPS,
  QUALITY_HEADLINE,
  questionMix,
  sharedAnswersText,
  sharedAreaNotes,
  SINGLE_ANSWER_EARLY_SIGN,
  SINGLE_ANSWER_WEAK,
  SUGGESTION,
  UNIFORM_OUTCOME,
  weakLowerAreas,
  WITHHELD_ALTERNATIVE_NOTE,
  WITHHELD_HEADING,
  WITHHELD_MEANING,
  WITHHELD_NEXT,
  type AdaptiveReport,
  type CareerEntry,
  type TargetResult,
} from '../adaptive/report.ts';
import { BAND_HEADINGS, SENSITIVITY_TEXT, type CareerBand, type TargetStatus } from '../adaptive/scoring.ts';
import type { AreaView, CareerGroupView, CareerView, ResultView, ServiceMode } from './contracts.ts';

const LEVEL: Readonly<Record<TargetStatus, AreaView['level']>> = Object.freeze({
  high: 'higher', leaning_high: 'higher', middle: 'middle', low: 'lower', leaning_low: 'lower', mixed: 'mixed', unfamiliar: 'none', skipped: 'none', unavailable: 'none', none: 'none',
});

/** "NOT SUGGESTED - these groups come..." → "Not suggested: these groups come...": headings are written for a terminal. */
function sentence(heading: string): string {
  const [first = '', ...rest] = heading.split(' - ');
  const head = first === first.toUpperCase() ? first.charAt(0) + first.slice(1).toLowerCase() : first;
  return rest.length === 0 ? head : `${head}: ${rest.join(' - ')}`;
}

/** "OVERALL: NO CLEAR PREFERENCE YET. You gave..." → title and text. */
export function splitHeadline(text: string): { title: string; text: string } {
  const at = text.indexOf('. ');
  const lead = (at < 0 ? text : text.slice(0, at)).split(': ').at(-1)!;
  return { title: lead.charAt(0) + lead.slice(1).toLowerCase(), text: at < 0 ? '' : text.slice(at + 2) };
}

function careerView(report: AdaptiveReport, c: CareerEntry): CareerView {
  const shared = sharedAreaNotes(report, c);
  const howFirm: string[] = [];
  if (c.sensitivity !== undefined) howFirm.push(SENSITIVITY_TEXT[c.sensitivity]);
  if (c.fewAnswers && (c.band === 'stronger' || c.band === 'promising' || c.band === 'possible_alternative')) howFirm.push(SINGLE_ANSWER_EARLY_SIGN);
  if (weakLowerAreas(c).length > 0) howFirm.push(SINGLE_ANSWER_WEAK);
  if (c.band === 'insufficient_evidence') howFirm.push('Skipped or unanswered questions are not counted against you; there is simply nothing to go on yet.');
  return Object.freeze({
    id: c.careerId,
    name: c.name,
    description: c.description,
    distinction: c.distinction,
    notes: Object.freeze([...c.notes, ...shared.differs]),
    reasons: c.reasons,
    howFirm: Object.freeze(howFirm),
    sharesAnswersWith: Object.freeze([...shared.inseparable]),
    tryThis: c.tryThis === '' ? null : c.tryThis,
  });
}

function areaView(t: TargetResult, note: string | null = null, neutral = false): AreaView {
  return Object.freeze({ name: t.name, statusText: t.statusText, level: neutral && t.answered > 0 ? 'middle' : LEVEL[t.status], answers: t.answered, note: note ?? (t.coverage === 'single_answer' ? 'Based on one answer' : null) });
}

export function buildResultView(report: AdaptiveReport, mode: ServiceMode): ResultView {
  const mix = questionMix(report);
  const quality = report.quality;
  const suggest = quality.mayShowLeadingDirections;
  const byBand = (band: CareerBand): readonly CareerEntry[] => report.careers.filter((c) => c.band === band);
  const leadingAll = [...byBand('stronger'), ...byBand('promising')];
  const groups: CareerGroupView[] = [];
  const add = (id: CareerGroupView['id'], title: string, meaning: string, nextStep: string, list: readonly CareerEntry[]): void => {
    if (list.length === 0) return;
    const careers = [...list].sort((a, b) => a.name.localeCompare(b.name)).map((c) => careerView(report, c));
    groups.push(Object.freeze({ id, title, meaning, nextStep, careers: Object.freeze(careers) }));
  };
  if (suggest) {
    add('leading_stronger', BAND_HEADINGS.stronger, BAND_MEANING.stronger, SUGGESTION.stronger, byBand('stronger').filter((c) => !c.fewAnswers));
    add('leading_promising', BAND_HEADINGS.promising, BAND_MEANING.promising, SUGGESTION.promising, byBand('promising').filter((c) => !c.fewAnswers));
    add('early_signs', sentence(EARLY_SIGN_HEADING), EARLY_SIGN_MEANING, SUGGESTION.promising, leadingAll.filter((c) => c.fewAnswers));
  } else {
    add('not_suggested', sentence(WITHHELD_HEADING), WITHHELD_MEANING, WITHHELD_NEXT, leadingAll);
  }
  add('possible_alternative', BAND_HEADINGS.possible_alternative, suggest ? BAND_MEANING.possible_alternative : `${BAND_MEANING.possible_alternative} ${WITHHELD_ALTERNATIVE_NOTE}`, SUGGESTION.possible_alternative, byBand('possible_alternative'));
  add('worth_exploring', BAND_HEADINGS.worth_exploring, BAND_MEANING.worth_exploring, SUGGESTION.worth_exploring, byBand('worth_exploring'));
  const lessReflected = lessReflectedText(report);
  add('less_reflected', lessReflected.heading, BAND_MEANING.less_reflected, lessReflected.next, byBand('less_reflected'));
  add('insufficient_evidence', BAND_HEADINGS.insufficient_evidence, BAND_MEANING.insufficient_evidence, SUGGESTION.insufficient_evidence, byBand('insufficient_evidence'));

  const headlineText = report.uniformPattern !== null ? UNIFORM_OUTCOME[report.uniformPattern] : QUALITY_HEADLINE[quality.verdict];
  const opposite = new Set(quality.measures.conflictingTopics);
  return Object.freeze({
    mode,
    ended: report.ended,
    questionsSeen: report.questionsPresented,
    interestAnswered: mix.interestAnswered,
    skipped: report.skipped,
    notTriedYet: report.notTriedYet,
    draftQuestionsShown: report.draftQuestionsShown,
    headline: headlineText === null ? null : Object.freeze({ ...splitHeadline(headlineText), findings: Object.freeze(quality.verdict === 'adequate' ? [] : quality.findings.map((f) => f.text)) }),
    suggestsDirections: suggest,
    groups: Object.freeze(groups),
    sharedAnswers: Object.freeze(inseparableGroups(report).map((g) => `${g.names.join(', ')} appear together. ${sharedAnswersText(report, g.names)}`)),
    areas: Object.freeze(report.domains.map((d) => areaView(d, !d.mixed ? null : opposite.has(d.targetId) ? 'Your answers about this area pointed in opposite directions' : 'You rated some activities here much higher than others'))),
    thinking: Object.freeze(report.constructs.map((t) => areaView(t))),
    // Work style has two equal sides, so "higher"/"lower" would be misleading: one neutral marker.
    workStyle: Object.freeze(report.facets.map((t) => areaView(t, null, true))),
    learning: report.learning,
    experience: report.experience,
    exploreNext: report.exploreNext,
    nextSteps: NEXT_STEPS,
    limitations: LIMITATIONS_PARAGRAPH,
  });
}
