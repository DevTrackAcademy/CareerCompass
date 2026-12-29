import { randomUUID } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { eq, sql } from 'drizzle-orm';
import { beforeAll, describe, expect, it } from 'vitest';
import { AccessDenied, readAnswersAsAdmin } from '../../src/server/admin/answer-access.js';
import { ensureRelease, expireAttempts, finishEarly, loadAttempt, moveAttempt, purgeDiscardedAnswers, replaceAnswers, saveAnswer, saveAnswers, supersedeAttempt } from '../../src/server/assessment/store.js';
import { PERMISSION_IDS } from '../../src/lib/roles.js';
import { assessmentAnswer, assessmentAttempt, assessmentRelease, assessmentResult, auditLog, feedback, invitation, neonUser, userProfile } from '../../src/server/db/schema/index.js';
import { TERMS_VERSION } from '../../src/server/people/consent.js';
import { addCollege, addRelease, addUser, begin, createDatabase, databaseError, day, RESULT } from './helpers.js';

let db;
beforeAll(async () => {
  ({ db } = await createDatabase());
}, 60_000);

/** A new student with an attempt and `count` saved answers. */
async function attemptWith(count = 0, releaseId) {
  const userId = await addUser(db);
  releaseId ??= await addRelease(db);
  const { attempt } = await begin(db, userId, releaseId);
  const ref = { attemptId: attempt.id, userId, releaseId };
  for (let i = 0; i < count; i++) expect(await save(ref, i)).toBe(true);
  return ref;
}
const save = (ref, position, more = {}) => saveAnswer(db, { ...ref, position, answer: { itemId: `q${position}`, status: 'answered', category: 4 }, status: 'in_progress', now: day(0), ...more });
const answersOf = (ref) => db.select().from(assessmentAnswer).where(eq(assessmentAnswer.attemptId, ref.attemptId));
const statusOf = async (ref) => (await db.select().from(assessmentAttempt).where(eq(assessmentAttempt.id, ref.attemptId)))[0];

describe('migrations', () => {
  it('create exactly the thirteen approved tables, and nothing for passwords, sessions or codes', async () => {
    const { rows } = await db.execute(sql`select table_name from information_schema.tables where table_schema = 'public' order by 1`);
    expect(rows.map((r) => r.table_name)).toEqual(['assessment_answer', 'assessment_attempt', 'assessment_exception', 'assessment_release', 'assessment_result', 'assessment_setting', 'audit_log', 'college', 'feedback', 'invitation', 'student_consent', 'student_profile', 'user_profile']);
    const { rows: columns } = await db.execute(sql`select column_name from information_schema.columns where table_schema = 'public' and column_name ~* 'password|session|otp|secret'`);
    expect(columns).toEqual([]);
  });

  it('never touch the tables of Neon Auth', () => {
    for (const file of readdirSync('migrations').filter((name) => name.endsWith('.sql'))) {
      const text = readFileSync(`migrations/${file}`, 'utf8').replace(/^--.*$/gm, '');
      // The only mention allowed is a reference to the user's ID.
      expect(text.replaceAll('REFERENCES "neon_auth"."user"("id")', '')).not.toMatch(/neon_auth/);
    }
  });
});

describe('attempts', () => {
  it('returns the active attempt instead of starting a second one', async () => {
    const userId = await addUser(db);
    const releaseId = await addRelease(db);
    const [a, b] = await Promise.all([begin(db, userId, releaseId), begin(db, userId, releaseId)]);
    expect([a.created, b.created].sort()).toEqual([false, true]);
    expect(a.attempt.id).toBe(b.attempt.id);
  });

  it('refuses a second active attempt in the database itself', async () => {
    const ref = await attemptWith();
    const second = db.insert(assessmentAttempt).values({ id: randomUUID(), userId: ref.userId, releaseId: ref.releaseId, termsVersion: TERMS_VERSION, attemptNumber: 2, seed: 's', createdAt: day(0), updatedAt: day(0), expiresAt: day(30) });
    expect(await databaseError(second)).toContain('assessment_attempt_one_active_idx');
  });

  it('allows several finished attempts and numbers them', async () => {
    const ref = await attemptWith(1);
    expect(await finishEarly(db, { ...ref, answerCount: 1, result: RESULT, now: day(1) })).toBe(true);
    const next = await begin(db, ref.userId, ref.releaseId, day(31));
    expect(next).toMatchObject({ created: true, attempt: { attemptNumber: 2 } });
  });

  it('does not load or change another student’s attempt', async () => {
    const ref = await attemptWith(1);
    const stranger = { ...ref, userId: await addUser(db) };
    expect(await loadAttempt(db, stranger)).toBeUndefined();
    expect(await save(stranger, 1)).toBe(false);
    expect(await supersedeAttempt(db, stranger)).toBe(false);
  });
});

describe('answers', () => {
  it('saves one of two answers sent for the same position', async () => {
    const ref = await attemptWith(2);
    const results = await Promise.all([save(ref, 2), save(ref, 2, { answer: { itemId: 'other', status: 'skipped' } })]);
    expect(results.sort()).toEqual([false, true]);
    expect(await answersOf(ref)).toHaveLength(3);
    expect((await statusOf(ref)).answerCount).toBe(3);
  });

  it('refuses skipped-ahead, repeated and late answers', async () => {
    const ref = await attemptWith(1);
    expect(await save(ref, 0)).toBe(false);
    expect(await save(ref, 5)).toBe(false);
    expect(await save(ref, 1, { now: day(30) })).toBe(false);
  });

  it('saves nothing when any part fails', async () => {
    const ref = await attemptWith(1);
    // q0 is already answered, so the insert fails after the attempt was updated.
    expect(await databaseError(save(ref, 1, { answer: { itemId: 'q0', status: 'skipped' } }))).toContain('assessment_answer_item_unique');
    expect((await statusOf(ref)).answerCount).toBe(1);
    // A result that cannot be saved also undoes the last answer and the completion.
    await expect(save(ref, 1, { status: 'completed', result: {} })).rejects.toThrow();
    expect(await statusOf(ref)).toMatchObject({ status: 'in_progress', answerCount: 1 });
    expect(await answersOf(ref)).toHaveLength(1);
  });

  it('saves the last answer, the completion and the result together', async () => {
    const ref = await attemptWith(1);
    expect(await save(ref, 1, { status: 'completed', result: RESULT })).toBe(true);
    expect((await statusOf(ref)).status).toBe('completed');
    const [result] = await db.select().from(assessmentResult).where(eq(assessmentResult.attemptId, ref.attemptId));
    expect(result).toMatchObject({ result: RESULT, suggestsDirections: true, leadingCareerIds: ['data-scientist'] });
    expect(await save(ref, 2)).toBe(false);
  });

  it('saves the skipped rest, the completion, the result and the stage insights together, or nothing of it', async () => {
    const ref = await attemptWith(2);
    const rest = ['q2', 'q3', 'q4'].map((itemId) => ({ itemId, status: 'skipped' }));
    const stageInsights = { format: 1, stages: [], byStage: {} };
    const end = (more) => saveAnswers(db, { ...ref, position: 2, answers: rest, status: 'completed', result: RESULT, stageInsights, now: day(1), ...more });
    const nothing = async () => {
      expect(await statusOf(ref)).toMatchObject({ status: 'in_progress', answerCount: 2, closedAt: null });
      expect(await answersOf(ref)).toHaveLength(2);
      expect(await db.select().from(assessmentResult).where(eq(assessmentResult.attemptId, ref.attemptId))).toEqual([]);
    };
    // The last of them was already answered, the result cannot be saved, or another request got there first.
    expect(await databaseError(end({ answers: [...rest.slice(0, 2), { itemId: 'q0', status: 'skipped' }] }))).toContain('assessment_answer_item_unique');
    await nothing();
    await expect(end({ result: {} })).rejects.toThrow();
    await nothing();
    expect(await end({ position: 1 })).toBe(false);
    await nothing();

    expect(await end()).toBe(true);
    expect(await statusOf(ref)).toMatchObject({ status: 'completed', answerCount: 5, closedAt: day(1) });
    expect((await answersOf(ref)).map(({ position, itemId, status }) => [position, itemId, status]).sort()).toEqual([[0, 'q0', 'answered'], [1, 'q1', 'answered'], [2, 'q2', 'skipped'], [3, 'q3', 'skipped'], [4, 'q4', 'skipped']]);
    const mine = eq(assessmentResult.attemptId, ref.attemptId);
    expect((await db.select().from(assessmentResult).where(mine))[0].result).toEqual({ ...RESULT, stageInsights });
    expect(await end()).toBe(false);
    // The saved insights cannot be changed or taken away afterwards.
    expect(await databaseError(db.update(assessmentResult).set({ result: RESULT }).where(mine))).toContain('cannot be changed');
    expect(await databaseError(db.execute(sql`update assessment_result set result = jsonb_set(result, '{stageInsights,byStage}', '{"1": {}}') where attempt_id = ${ref.attemptId}`))).toContain('cannot be changed');
    expect(await databaseError(db.delete(assessmentResult).where(mine))).toContain('cannot be deleted');
  });

  it.each([
    ['answered without a value', { status: 'answered' }],
    ['answered with two values', { status: 'answered', category: 1, optionId: 'a' }],
    ['skipped with a value', { status: 'skipped', category: 1 }],
  ])('refuses an answer that is %s', async (_, answer) => {
    const ref = await attemptWith();
    expect(await databaseError(save(ref, 0, { answer: { itemId: 'x', ...answer } }))).toContain('assessment_answer_value_check');
  });

  it('refuses a 51st answer', async () => {
    const ref = await attemptWith(50);
    expect(await databaseError(save(ref, 50))).toContain('assessment_attempt_answer_count_check');
  });
});

describe('records that cannot change', () => {
  it('refuses to change or delete a release', async () => {
    const id = await addRelease(db);
    expect(await databaseError(db.update(assessmentRelease).set({ bankVersion: 'other' }).where(eq(assessmentRelease.id, id)))).toContain('cannot be changed');
    expect(await databaseError(db.delete(assessmentRelease).where(eq(assessmentRelease.id, id)))).toContain('cannot be changed');
  });

  it('keeps the first copy when the same release is saved again', async () => {
    const release = { fingerprint: 'f1', engineVersion: 'v1', compatibilityKey: 'k', mode: 'demonstration', policyHash: 'p', componentHashes: {}, bankVersion: 'a' };
    const id = await ensureRelease(db, release);
    expect(await ensureRelease(db, { ...release, bankVersion: 'b' })).toBe(id);
    await expect(ensureRelease(db, { ...release, compatibilityKey: 'other' })).rejects.toThrow('different compatibility key');
  });

  it.each([
    ['stopped early', (ref) => finishEarly(db, { ...ref, answerCount: 2, result: RESULT, now: day(1) })],
    ['completed', (ref) => save(ref, 2, { status: 'completed', result: RESULT, now: day(1) })],
  ])('refuses to change answers and results, or to delete them once the survey is %s', async (_, end) => {
    const ref = await attemptWith(2);
    const mine = eq(assessmentAnswer.attemptId, ref.attemptId);
    // During the survey an answer can be taken away for another one, but never rewritten.
    expect(await databaseError(db.update(assessmentAnswer).set({ category: 1 }).where(mine))).toContain('cannot be changed');
    const undone = db.transaction(async (tx) => {
      expect(await tx.delete(assessmentAnswer).where(mine).returning()).toHaveLength(2);
      throw new Error('undo');
    });
    await expect(undone).rejects.toThrow('undo');
    expect(await end(ref)).toBe(true);
    expect(await databaseError(db.update(assessmentAnswer).set({ category: 1 }).where(mine))).toContain('cannot be changed');
    expect(await databaseError(db.delete(assessmentAnswer).where(mine))).toContain('cannot be deleted');
    const attempt = await loadAttempt(db, ref);
    expect(await replaceAnswers(db, { attempt, answers: attempt.answers.slice(0, 1), now: day(1) })).toBe(false);
    expect(await databaseError(db.delete(assessmentResult).where(eq(assessmentResult.attemptId, ref.attemptId)))).toContain('cannot be deleted');
    expect(await databaseError(db.update(assessmentResult).set({ result: {} }).where(eq(assessmentResult.attemptId, ref.attemptId)))).toContain('cannot be changed');
  });
});

describe('expiry and retention', () => {
  it('expires after 30 idle days, keeps answers for 30 more, then removes only those', async () => {
    const idle = await attemptWith(2);
    const finished = await attemptWith(1);
    await finishEarly(db, { ...finished, answerCount: 1, result: RESULT, now: day(1) });

    await expireAttempts(db, { now: day(29), userId: idle.userId });
    expect((await statusOf(idle)).status).toBe('in_progress');
    // Noticed late, on day 45, but expired on day 30.
    await expireAttempts(db, { now: day(45) });
    expect(await statusOf(idle)).toMatchObject({ status: 'expired', closedAt: day(30) });

    await purgeDiscardedAnswers(db, { now: day(59) });
    expect(await answersOf(idle)).toHaveLength(2);
    await purgeDiscardedAnswers(db, { now: day(60) });
    expect(await answersOf(idle)).toHaveLength(0);
    expect(await statusOf(idle)).toMatchObject({ status: 'expired', answerCount: 2, answersPurgedAt: day(60) });

    expect(await answersOf(finished)).toHaveLength(1);
    expect(await db.select().from(assessmentResult).where(eq(assessmentResult.attemptId, finished.attemptId))).toHaveLength(1);
  });

  it('starts a new attempt after expiry or supersession', async () => {
    const ref = await attemptWith(1);
    expect(await begin(db, ref.userId, ref.releaseId, day(31))).toMatchObject({ created: true, attempt: { attemptNumber: 2 } });
    const other = await attemptWith(1);
    expect(await supersedeAttempt(db, other)).toBe(true);
    expect((await statusOf(other)).status).toBe('superseded');
    expect((await begin(db, other.userId, other.releaseId)).created).toBe(true);
  });
});

describe('moving to a release with new wording', () => {
  const yes = async () => true;

  it('needs a replay check that returns exactly true', async () => {
    const ref = await attemptWith(1);
    const target = { ...ref, releaseId: await addRelease(db) };
    await expect(moveAttempt(db, target)).rejects.toThrow('without a replay check');
    expect(await moveAttempt(db, { ...target, verifyReplay: async () => 'yes' })).toBe('incompatible');
    expect((await statusOf(ref)).releaseId).toBe(ref.releaseId);
  });

  it.each([['compatibilityKey', 'changed'], ['engineVersion', 'v2'], ['mode', 'student'], ['policyHash', 'changed']])('refuses a different %s, whatever the replay says', async (field, value) => {
    const ref = await attemptWith(1);
    expect(await moveAttempt(db, { ...ref, releaseId: await addRelease(db, { [field]: value }), verifyReplay: yes })).toBe('incompatible');
  });

  it('keeps the release each answer was given under', async () => {
    const ref = await attemptWith(2);
    const next = { ...ref, releaseId: await addRelease(db) };
    let seen;
    expect(await moveAttempt(db, { ...next, verifyReplay: async (input) => { seen = input; return true; } })).toBe('moved');
    expect(seen.answers.map((a) => a.itemId)).toEqual(['q0', 'q1']);
    // A request that still holds the old release cannot save.
    expect(await save(ref, 2)).toBe(false);
    expect(await save(next, 2)).toBe(true);
    expect((await loadAttempt(db, ref)).answers.map((a) => a.releaseId)).toEqual([ref.releaseId, ref.releaseId, next.releaseId]);
  });
});

describe('admin access to answers', () => {
  const logFor = (ref) => db.select().from(auditLog).where(eq(auditLog.attemptId, ref.attemptId));

  it('refuses everyone but an active Super Admin, and logs nothing', async () => {
    const ref = await attemptWith(1);
    const collegeId = await addCollege(db);
    const others = [ref.userId, await addUser(db, { role: 'staff', collegeId, permissions: PERMISSION_IDS }), await addUser(db, { role: 'super_admin', status: 'suspended' }), randomUUID()];
    for (const adminUserId of others) await expect(readAnswersAsAdmin(db, { adminUserId, attemptId: ref.attemptId })).rejects.toThrow(AccessDenied);
    expect(await logFor(ref)).toHaveLength(0);
  });

  it('logs the access and returns the answers', async () => {
    const ref = await attemptWith(2);
    const adminUserId = await addUser(db, { role: 'super_admin' });
    expect(await readAnswersAsAdmin(db, { adminUserId, attemptId: ref.attemptId })).toHaveLength(2);
    expect(await logFor(ref)).toMatchObject([{ actorUserId: adminUserId, targetUserId: ref.userId, action: 'answers.view' }]);
  });

  it('returns no answers when the access cannot be logged', async () => {
    const ref = await attemptWith(1);
    const adminUserId = await addUser(db, { role: 'super_admin' });
    let answersRead = false;
    const broken = new Proxy(db, { get(target, key) {
      if (key === 'insert') return () => ({ values: async () => { throw new Error('log unavailable'); } });
      if (key === 'select') return (...args) => { if (args.length === 0) answersRead = true; return target.select(...args); };
      return target[key];
    } });
    await expect(readAnswersAsAdmin(broken, { adminUserId, attemptId: ref.attemptId })).rejects.toThrow('log unavailable');
    expect(answersRead).toBe(false);
  });

  it('deletes everything about a student with their login, keeps the log, and refuses other changes to it', async () => {
    const ref = await attemptWith(1);
    const adminUserId = await addUser(db, { role: 'super_admin' });
    await finishEarly(db, { ...ref, answerCount: 1, result: RESULT, now: day(1) });
    await db.insert(feedback).values({ attemptId: ref.attemptId, responseType: 'aligned' });
    await readAnswersAsAdmin(db, { adminUserId, attemptId: ref.attemptId });

    // As when Neon Auth deletes the user: its database role looks for tables only in its own schema.
    await db.transaction(async (tx) => {
      await tx.execute(sql`set local search_path = neon_auth`);
      await tx.delete(neonUser).where(eq(neonUser.id, ref.userId));
    });
    expect(await db.select().from(userProfile).where(eq(userProfile.userId, ref.userId))).toHaveLength(0);
    expect(await answersOf(ref)).toHaveLength(0);
    expect(await db.select().from(feedback).where(eq(feedback.attemptId, ref.attemptId))).toHaveLength(0);
    const mine = eq(auditLog.actorUserId, adminUserId);
    expect(await db.select().from(auditLog).where(mine)).toMatchObject([{ targetUserId: null, attemptId: null, action: 'answers.view' }]);

    expect(await databaseError(db.update(auditLog).set({ createdAt: day(9) }).where(mine))).toContain('cannot be changed');
    expect(await databaseError(db.delete(auditLog).where(mine))).toMatch(/cannot be (changed|deleted)/);
  });
});

describe('rules about people in the database itself', () => {
  it('knows the same staff permissions as the application', async () => {
    const collegeId = await addCollege(db);
    await addUser(db, { role: 'staff', collegeId, permissions: PERMISSION_IDS });
    for (const { table, name } of [{ table: 'user_profile', name: 'user_profile_permissions_check' }, { table: 'invitation', name: 'invitation_permissions_check' }]) {
      const { rows } = await db.execute(sql`select pg_get_constraintdef(oid) as rule from pg_constraint where conname = ${name} and conrelid = ${table}::regclass`);
      expect([...rows[0].rule.matchAll(/'([a-z]+\.[a-z]+)'/g)].map(([, id]) => id)).toEqual(PERMISSION_IDS);
    }
  });

  it.each([
    ['an unknown role', { role: 'owner' }, 'user_profile_role_check'],
    ['a College Admin, a role that no longer exists', { role: 'college_admin', college: true }, 'user_profile_role_check'],
    ['a Super Admin with a college', { role: 'super_admin', college: true }, 'user_profile_role_college_check'],
    ['staff without a college', { role: 'staff' }, 'user_profile_role_college_check'],
    ['staff who are only waiting', { role: 'staff', college: true, collegeStatus: 'pending' }, 'user_profile_role_college_check'],
    ['a student with permissions', { role: 'student', permissions: ['students.view'] }, 'user_profile_permissions_check'],
    ['an unknown permission', { role: 'staff', college: true, permissions: ['everything'] }, 'user_profile_permissions_check'],
  ])('refuses %s', async (_, { college: needsCollege, ...values }, rule) => {
    const collegeId = needsCollege ? { collegeId: await addCollege(db) } : {};
    expect(await databaseError(addUser(db, { ...values, ...collegeId }))).toContain(rule);
  });

  it('refuses a second open invitation for one email', async () => {
    const values = () => ({ email: 'twice@example.com', name: 'A', role: 'super_admin', tokenHash: randomUUID(), expiresAt: day(3) });
    await db.insert(invitation).values(values());
    expect(await databaseError(db.insert(invitation).values(values()))).toContain('invitation_one_open_idx');
  });
});
