/** The final question bank against the original one, both on the unchanged engine. */
import { createHash, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { createAssessment } from '../../src/server/assessment/assessment.js';
import { createEngine, FINAL_BANK } from '../../src/server/assessment/engine.js';
import { ensureRelease, startAttempt } from '../../src/server/assessment/store.js';
import { assessmentAttempt, assessmentRelease } from '../../src/server/db/schema/index.js';
import { validateQuestionBank } from '../../src/v2/config/questionBankValidator.ts';
import { createCareerConfig } from '../../src/v2/content/careerConfig.ts';
import { createSampleQuestionBank } from '../../src/v2/content/sampleQuestionBank.ts';
import { addUser, createDatabase } from './helpers.js';
import { TERMS_VERSION } from '../../src/server/people/consent.js';

const ORIGINAL = { version: 'original', questions: createSampleQuestionBank() };
const original = createEngine('demonstration', Date.now, ORIGINAL);
const final = createEngine('demonstration');
const questions = FINAL_BANK.questions.questions;

/** A question without its wording and version. */
const withoutWording = ({ text, scenarioContext, options, metadata: { version, ...metadata }, ...rest }) => ({
  ...rest, metadata, ...(options && { options: options.map(({ label, ...option }) => option) }),
});

describe('final bank: data', () => {
  it('is the handover file, unchanged', () => {
    const file = readFileSync('src/server/assessment/bank/v2-final-2026-12-24.json', 'utf8').replace(/\r\n/g, '\n');
    expect(createHash('sha256').update(file).digest('hex')).toBe('a582a557e6531d91033470afb485f94c01d236ce36d15861ddd4c7a8c4712f56');
    expect(FINAL_BANK.version).toBe('v2-final-2026-12-24');
  });

  it('passes the engine’s validation: 220 unique questions, all still drafts without a review', () => {
    expect(validateQuestionBank(FINAL_BANK.questions, createCareerConfig()).ok).toBe(true);
    expect(new Set(questions.map((q) => q.id)).size).toBe(220);
    expect(questions).toHaveLength(220);
    expect(questions.every((q) => q.metadata.status === 'draft' && q.metadata.reviews === undefined)).toBe(true);
  });

  it('differs from the original bank only in wording and question versions', () => {
    expect(questions.map(withoutWording)).toEqual(JSON.parse(JSON.stringify(ORIGINAL.questions.questions)).map(withoutWording));
  });

  it('is a release of its own, on the same rules, and stays closed to students', () => {
    const [a, b] = [original.release, final.release];
    expect(b.fingerprint).toBe('8906640252eabb0d611c612ce1209846de781e4aaa81cea6cf01a2ef2081edeb');
    expect(a.fingerprint).not.toBe(b.fingerprint);
    expect({ ...b.componentHashes, questionBank: '' }).toEqual({ ...a.componentHashes, questionBank: '' });
    expect(b).toMatchObject({ mode: 'demonstration', policyHash: a.policyHash, engineVersion: a.engineVersion, bankVersion: FINAL_BANK.version });
    expect(createEngine('student').service.availability().available).toBe(false);
  });
});

/** The same small random generator for both banks. */
const random = (seed) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
const STYLES = {
  interested: (q, r) => (/_(server_apis|data_pipelines|cloud_infrastructure)_/.test(q.itemId) ? 4 : r < 0.8 ? 0 : 1),
  mixed: (q, r) => Math.floor(r * q.options.length),
  same: () => 2,
  skipping: (q, r) => (r < 0.4 ? 'skipped' : r < 0.6 && q.allowNotTriedYet ? 'not_tried_yet' : 3),
};
function run(engine, seed, style, stopAfter = Infinity) {
  const at = new Date();
  const attempt = { id: randomUUID(), status: 'in_progress', seed: `seed-${seed}`, consentVersion: null, createdAt: at, updatedAt: at, expiresAt: new Date(at.getTime() + 60_000), answers: [] };
  return engine.withAttempt(attempt, (token, row) => {
    const next = random(seed);
    const shown = [];
    let session = engine.service.getSession(token);
    while (session.question && shown.length < stopAfter) {
      const { question } = session;
      shown.push(question);
      const choice = STYLES[style](question, next());
      const answer = typeof choice === 'string' ? { status: choice } : { status: 'answered', value: question.options[Math.min(choice, question.options.length - 1)].value };
      ({ session } = engine.service.submitAnswer(token, { position: question.position, itemId: question.itemId, ...answer }));
    }
    if (session.state === 'in_progress') session = engine.service.finishEarly(token);
    return { shown, state: session.state, answers: row().answers, result: engine.service.getResult(token) };
  });
}
/** Everything except the words of a question. */
const logic = ({ shown, result, ...rest }) => ({
  ...rest,
  shown: shown.map(({ text, ...question }) => question),
  result: { ...result, learning: result.learning.map((entry) => entry.answer), experience: result.experience.map((entry) => entry.answer) },
});

describe('final bank: behaviour', () => {
  const cases = Object.keys(STYLES).flatMap((style, i) => [[style, i + 1, Infinity], [style, i + 11, Infinity], [style, i + 21, 5 + i * 9]]);

  it.each(cases)('%s answers, seed %i, stop after %d: same questions, order, end and result as the original bank', (style, seed, stopAfter) => {
    const b = run(final, seed, style, stopAfter);
    expect(logic(b)).toEqual(logic(run(original, seed, style, stopAfter)));
    // The same seed and answers always give the same survey and result, in a new engine too.
    expect(run(createEngine('demonstration'), seed, style, stopAfter)).toEqual(b);
  });

  it('sends the browser the final wording, and nothing about how an answer is used', () => {
    const byId = new Map(questions.map((q) => [q.id, q]));
    for (const style of Object.keys(STYLES)) {
      for (const question of run(final, 5, style).shown) {
        const { text, type, scale, options } = byId.get(question.itemId);
        expect(['rating', 'experience']).toContain(type);
        expect(question.text).toBe(text);
        expect(question.options.map((option) => option.label)).toEqual(scale ? scale.anchors : options.map((option) => option.label));
        expect(Object.keys(question).sort()).toEqual(['allowNotTriedYet', 'draft', 'itemId', 'kind', 'options', 'position', 'stage', 'stageIntro', 'stageTitle', 'text', 'why']);
        for (const option of question.options) expect(Object.keys(option).sort()).toEqual(['label', 'value']);
      }
    }
  });
});

describe('final bank: beside a release that is already saved', () => {
  it('leaves that release unchanged and never moves its attempts', async () => {
    const { client, db } = await createDatabase();
    const read = async (id) => (await db.select().from(assessmentRelease).where(eq(assessmentRelease.id, id)))[0];
    const oldId = await ensureRelease(db, original.release);
    const before = await read(oldId);
    const userId = await addUser(db);
    const { attempt } = await startAttempt(db, { userId, releaseId: oldId, attempt: original.newSession({ acknowledged: true }), termsVersion: TERMS_VERSION });

    const assessment = createAssessment({ db, mode: 'demonstration' });
    await expect(assessment.readAttempt({ userId, attemptId: attempt.id })).rejects.toMatchObject({ code: 'VERSION_CHANGED' });
    const { attemptId } = await assessment.startAttempt({ userId, input: { acknowledged: true } });
    const rows = await db.select().from(assessmentAttempt).where(eq(assessmentAttempt.userId, userId));
    expect(rows.find((row) => row.id === attempt.id)).toMatchObject({ status: 'superseded', releaseId: oldId });
    const current = await read(rows.find((row) => row.id === attemptId).releaseId);
    expect(current).toMatchObject({ fingerprint: final.release.fingerprint, bankVersion: FINAL_BANK.version });
    // The questions stay in the application's files, never in the database.
    expect(JSON.stringify(current).length).toBeLessThan(2000);
    expect(await read(oldId)).toEqual(before);
    await client.close();
  });
});
