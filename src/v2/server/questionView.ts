/**
 * DevTrack V2 — what the browser is told about the current question (mega mission 27).
 * Only what a person needs to answer it: no target, scoring key, similarity group or review record.
 */
import type { AdaptiveEngine, SessionSnapshot } from '../adaptive/engine.ts';
import { isDraftLevel } from '../adaptive/policy.ts';
import { targetNames, traceReason } from '../adaptive/report.ts';
import type { QuestionView } from './contracts.ts';

export const REPORT_ONLY_STAGE = 6;

const STAGE_TEXT: Readonly<Record<number, readonly [string, string]>> = Object.freeze({
  1: ['Your interests', 'One question about each of ten kinds of technology work.'],
  2: ['How you like to think and work', 'These answers add notes to your summary. They do not decide which directions appear.'],
  3: ['Looking closer', 'Kinds of work not asked about yet, then second questions about some of the others. Your answers partly decide which come first.'],
  4: ['Following up', 'These questions depend on your answers: about directions they point to, or topics you skipped.'],
  5: ['Final checks', 'The thinking topics not asked about yet, and more questions about kinds of work you have seen before.'],
  6: ['Almost done', 'A few questions about learning and experience. They appear in your summary only and do not affect any result.'],
});

/** The value a rating option is sent back as: its 1-based number. */
export function ratingValue(value: string, points: number): number | undefined {
  if (!/^[1-9]$/.test(value)) return undefined;
  const n = Number(value);
  return n <= points ? n : undefined;
}

export function questionView(engine: AdaptiveEngine, snapshot: SessionSnapshot): QuestionView | null {
  const next = snapshot.next;
  if (next.kind !== 'present') return null;
  const { item, trace, allowNotTriedYet } = next;
  const stage = next.stage === 'report_only' ? REPORT_ONLY_STAGE : next.stage;
  const [stageTitle, stageIntro] = STAGE_TEXT[stage]!;
  const kind = item.kind === 'experience' ? 'experience' : 'rating';
  return Object.freeze({
    position: snapshot.presentedCount,
    itemId: item.id,
    text: item.text,
    kind,
    options: Object.freeze(item.labels.map((label, i) => Object.freeze({ value: kind === 'experience' ? item.optionIds[i]! : String(i + 1), label }))),
    allowNotTriedYet,
    stage,
    stageTitle,
    stageIntro,
    why: traceReason(trace, targetNames(engine)),
    draft: isDraftLevel(item.bankLifecycle),
  });
}
