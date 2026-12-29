import { describe, expect, it } from 'vitest';
import { compatibilityKey } from '../../src/server/assessment/compatibility.js';
import { createSampleQuestionBank } from '../../src/v2/content/sampleQuestionBank.ts';

const hashes = { questionBank: 'b', careerConfiguration: 'c', selectionPolicy: 's' };
const keyOf = (edit = () => {}, more = {}) => {
  const bank = structuredClone(createSampleQuestionBank());
  edit(bank);
  return compatibilityKey({ bank, componentHashes: hashes, engineVersion: 'v1', ...more });
};
const original = keyOf();

describe('compatibility key, on the engine’s real bank', () => {
  it('ignores question wording, option labels and question version numbers', () => {
    expect(keyOf((bank) => {
      for (const q of bank.questions) {
        q.text += ' (reworded)';
        q.metadata.version += 1;
        if (q.scenarioContext) q.scenarioContext += ' (reworded)';
        for (const option of q.options ?? []) option.label += ' (reworded)';
      }
    }, { componentHashes: { ...hashes, questionBank: 'changed' } })).toBe(original);
  });

  it.each([
    ['a question ID', (bank) => { bank.questions[0].id += 'x'; }],
    ['question order', (bank) => { bank.questions.reverse(); }],
    ['a removed question', (bank) => { bank.questions.pop(); }],
    ['a question status', (bank) => { bank.questions[0].metadata.status = 'retired'; }],
    ['a scoring link', (bank) => { const q = bank.questions.find((x) => x.measures); q.measures = structuredClone(q.measures); (Array.isArray(q.measures) ? q.measures[0] : q.measures).pole = 'changed'; }],
    ['an option ID', (bank) => { bank.questions.find((x) => x.options).options[0].id += 'x'; }],
  ])('changes with %s', (_, edit) => {
    expect(keyOf(edit)).not.toBe(original);
  });

  it('changes with the rules, the engine version and the meaning version', () => {
    expect(keyOf(undefined, { componentHashes: { ...hashes, selectionPolicy: 'changed' } })).not.toBe(original);
    expect(keyOf(undefined, { engineVersion: 'v2' })).not.toBe(original);
    expect(keyOf(undefined, { meaningVersion: 2 })).not.toBe(original);
  });
});
