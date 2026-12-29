/**
 * The only way to read a student's individual answers for someone else. SERVER ONLY. Only a Super Admin may; colleges see
 * results, never answers. The audit record is saved before any answer is read. If it cannot be saved, nothing is returned.
 */
import { asc, eq } from 'drizzle-orm';
import { ServiceError } from '../../v2/server/assessmentService.ts';
import { assessmentAnswer, assessmentAttempt, userProfile } from '../db/schema/index.js';
import { record } from '../people/people.js';

export class AccessDenied extends ServiceError {
  constructor() {
    super('FORBIDDEN', 'This account may not view individual answers.');
  }
}

/** `adminUserId` must come from the verified login session, never from the request. Returns undefined for an unknown attempt. */
export async function readAnswersAsAdmin(db, { adminUserId, attemptId }) {
  // Read from the database each time, so that suspending the account works at once.
  const [admin] = await db.select({ role: userProfile.role, status: userProfile.status }).from(userProfile).where(eq(userProfile.userId, adminUserId));
  if (admin?.role !== 'super_admin' || admin.status !== 'active') throw new AccessDenied();
  const [attempt] = await db.select({ userId: assessmentAttempt.userId }).from(assessmentAttempt).where(eq(assessmentAttempt.id, attemptId));
  if (!attempt) return undefined;
  await record(db, { userId: adminUserId }, 'answers.view', { targetUserId: attempt.userId, attemptId });
  return db.select().from(assessmentAnswer).where(eq(assessmentAnswer.attemptId, attemptId)).orderBy(asc(assessmentAnswer.position));
}
