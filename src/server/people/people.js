/**
 * Colleges, staff and students. SERVER ONLY. `actor` comes from access.js. For staff the college is always their own, read
 * from the database, never from the request. A person or college outside the actor's reach is "not found".
 */
import { and, asc, count, desc, eq, inArray, isNull, or, sql } from 'drizzle-orm';
import { remainingText } from '../../lib/cooldown.js';
import { isTestResult } from '../../lib/result.js';
import { LIST_LIMIT } from '../../lib/roles.js';
import { ServiceError } from '../../v2/server/assessmentService.ts';
import { can } from '../access.js';
import { expireExceptions, isOpenException, readCooldownDays, readCooldowns } from '../assessment/cooldown.js';
import { assessmentAttempt, assessmentException, assessmentResult, assessmentSetting, auditLog, college, invitation, neonUser, studentProfile, userProfile } from '../db/schema/index.js';
import { consentRequired, saveConsent } from './consent.js';

export const notFound = () => new ServiceError('NOT_FOUND', 'We could not find this.');
const refuse = (code, message) => new ServiceError(code, message);
const personName = sql`left(${neonUser.name}, 100)`;

export const record = (tx, actor, action, more = {}) => tx.insert(auditLog).values({ actorUserId: actor?.userId ?? null, action, ...more });

/** PostgreSQL's code for a value that must be unique. */
export const isDuplicate = (error) => (error?.cause?.code ?? error?.code) === '23505';

/**
 * The students whom the actor can reach. Every query about a college's students starts here. A Super Admin reaches every
 * college; anyone else only the college in their own profile.
 */
const ownStudents = (actor, ...statuses) => and(eq(userProfile.role, 'student'), actor.role === 'super_admin' ? undefined : eq(userProfile.collegeId, actor.collegeId), inArray(userProfile.collegeStatus, statuses));

// --- Colleges (Super Admin) ---------------------------------------------------------------------------------------------

export async function listColleges(db) {
  const people = (role, status) => sql`(select count(*)::int from user_profile p where p.college_id = ${college.id} and p.role = ${role} and p.college_status = ${status})`;
  return db.select({
    id: college.id, name: college.name, city: college.city, status: college.status,
    staff: people('staff', 'approved'), students: people('student', 'approved'), waiting: people('student', 'pending'),
  }).from(college).orderBy(asc(sql`lower(${college.name})`), asc(college.id)).limit(LIST_LIMIT);
}

/** For the student's own choice: only colleges that are active. */
export const listActiveColleges = (db) => db.select({ id: college.id, name: college.name, city: college.city }).from(college).where(eq(college.status, 'active')).orderBy(asc(sql`lower(${college.name})`), asc(college.id));

/** One college, or undefined. */
export const readCollege = async (db, collegeId) => (await db.select({ id: college.id, name: college.name, city: college.city, status: college.status }).from(college).where(eq(college.id, collegeId)))[0];

export async function createCollege(db, { actor, input }) {
  try {
    return await db.transaction(async (tx) => {
      const [{ id }] = await tx.insert(college).values(input).returning({ id: college.id });
      await record(tx, actor, 'college.create', { collegeId: id });
      return { id };
    });
  } catch (error) {
    throw isDuplicate(error) ? refuse('CONFLICT', 'This college is already registered in this city.') : error;
  }
}

/** Suspending a college stops its staff at once. Its students keep their own accounts and results. */
export async function setCollegeStatus(db, { actor, collegeId, input: { status } }) {
  return db.transaction(async (tx) => {
    const [before] = await tx.select({ status: college.status }).from(college).where(eq(college.id, collegeId)).for('update');
    if (!before) throw notFound();
    if (before.status !== status) {
      await tx.update(college).set({ status, updatedAt: new Date() }).where(eq(college.id, collegeId));
      await record(tx, actor, status === 'active' ? 'college.reinstate' : 'college.suspend', { collegeId });
    }
    return { status };
  });
}

// --- Staff and Super Admins (Super Admin) -------------------------------------------------------------------------------

const listRole = (db, role) => db.select({
  userId: userProfile.userId, name: personName, email: neonUser.email, status: userProfile.status, permissions: userProfile.permissions, collegeId: userProfile.collegeId, collegeName: college.name,
}).from(userProfile).innerJoin(neonUser, eq(neonUser.id, userProfile.userId)).leftJoin(college, eq(college.id, userProfile.collegeId))
  .where(eq(userProfile.role, role)).orderBy(asc(sql`lower(${neonUser.name})`), asc(userProfile.userId)).limit(LIST_LIMIT);
export const listStaff = (db) => listRole(db, 'staff');
export const listSuperAdmins = (db) => listRole(db, 'super_admin');

/**
 * All Super Admins are equal and can suspend or remove each other, and themselves, but one active one must stay. This
 * locks all of them in the same order, so two cannot remove each other at the same moment.
 */
async function keepOneSuperAdmin(tx, leavingId) {
  const admins = await tx.select({ userId: userProfile.userId, status: userProfile.status }).from(userProfile).where(eq(userProfile.role, 'super_admin')).orderBy(asc(userProfile.userId)).for('update');
  const leaves = admins.some(({ userId }) => userId === leavingId);
  if (leaves && !admins.some(({ userId, status }) => status === 'active' && userId !== leavingId)) throw refuse('CONFLICT', 'This is the last active Super Admin. Please assign another one first.');
}

/** Suspends or reinstates anyone, or changes the college and permissions of a staff member. */
export async function changePerson(db, { actor, userId, input: { status, collegeId, permissions } }) {
  return db.transaction(async (tx) => {
    if (status === 'suspended') await keepOneSuperAdmin(tx, userId);
    const reach = status ? undefined : eq(userProfile.role, 'staff');
    const [before] = await tx.select({ role: userProfile.role, status: userProfile.status, collegeId: userProfile.collegeId, permissions: userProfile.permissions }).from(userProfile).where(and(eq(userProfile.userId, userId), reach)).for('update');
    if (!before) throw notFound();
    const update = (values) => tx.update(userProfile).set({ ...values, updatedAt: new Date() }).where(eq(userProfile.userId, userId));
    if (status) {
      if (before.status !== status) {
        await update({ status });
        await record(tx, actor, status === 'active' ? 'user.reinstate' : 'user.suspend', { targetUserId: userId, collegeId: before.collegeId, details: { role: before.role } });
      }
      return { status };
    }
    if (collegeId !== before.collegeId) {
      const [target] = await tx.select({ id: college.id }).from(college).where(and(eq(college.id, collegeId), eq(college.status, 'active')));
      if (!target) throw refuse('INVALID_REQUEST', 'Please choose an active college.');
      await record(tx, actor, 'user.college', { targetUserId: userId, collegeId, details: { from: before.collegeId } });
    }
    if (permissions.join() !== before.permissions.join()) await record(tx, actor, 'user.permissions', { targetUserId: userId, collegeId, details: { permissions } });
    await update({ collegeId, permissions });
    return { collegeId, permissions };
  });
}

/**
 * Takes the role from a staff member or Super Admin, which stops the person at once. The login itself belongs to Neon Auth
 * and stays, so the person can be invited again, or register as a student like anyone else.
 */
export async function removePerson(db, { actor, userId }) {
  return db.transaction(async (tx) => {
    await keepOneSuperAdmin(tx, userId);
    const [removed] = await tx.delete(userProfile).where(and(eq(userProfile.userId, userId), inArray(userProfile.role, ['staff', 'super_admin']))).returning({ role: userProfile.role, collegeId: userProfile.collegeId });
    if (!removed) throw notFound();
    await record(tx, actor, 'user.remove', { targetUserId: userId, collegeId: removed.collegeId, details: { role: removed.role } });
    return {};
  });
}

// --- Students, seen by their college and by Super Admins ----------------------------------------------------------------

/**
 * The students of one college: approved ones and those waiting, each only if the actor may see them. `collegeId` is the
 * college that a Super Admin has opened. For staff it can only narrow the list, never widen it.
 */
export async function listStudents(db, actor, collegeId = actor.collegeId) {
  const statuses = [can(actor, 'students.view') && 'approved', can(actor, 'students.approve') && 'pending'].filter(Boolean);
  return statuses.length === 0 ? [] : findStudents(db, actor, and(ownStudents(actor, ...statuses), eq(userProfile.collegeId, collegeId)));
}

/** For a Super Admin: everyone who is in no college, because they do not study at one, theirs is not on our list, or it declined them. */
export async function listOtherStudents(db, actor) {
  if (actor.role !== 'super_admin') return [];
  return findStudents(db, actor, and(eq(userProfile.role, 'student'), or(isNull(userProfile.collegeId), eq(userProfile.collegeStatus, 'rejected'))));
}

/**
 * The students of `which`, each with the result of their newest completed survey if the actor may see results. A survey in
 * progress or stopped early never hides it, and stays in the student's own history. Never with single answers. A Super
 * Admin also gets `next`: when each student can take the next survey.
 */
async function findStudents(db, actor, which) {
  // Someone who is still waiting is not a member yet, so the college sees no phone number and no result.
  const isAdmin = actor.role === 'super_admin';
  const seesAll = ({ collegeStatus }) => isAdmin || collegeStatus === 'approved';
  const rows = await db.select({
    userId: userProfile.userId, name: personName, email: neonUser.email, collegeStatus: userProfile.collegeStatus, collegeName: college.name, unlistedCollegeName: studentProfile.unlistedCollegeName,
    phoneNumber: studentProfile.phoneNumber, course: studentProfile.course, department: studentProfile.department,
    yearOfStudy: studentProfile.yearOfStudy, graduationYear: studentProfile.graduationYear, rollNumber: studentProfile.rollNumber,
  }).from(userProfile).innerJoin(neonUser, eq(neonUser.id, userProfile.userId)).innerJoin(studentProfile, eq(studentProfile.userId, userProfile.userId)).leftJoin(college, eq(college.id, userProfile.collegeId))
    .where(which)
    // Those waiting come first.
    .orderBy(desc(userProfile.collegeStatus), asc(sql`lower(${neonUser.name})`), asc(userProfile.userId)).limit(LIST_LIMIT);
  const students = rows.map(({ phoneNumber, ...row }) => (seesAll(row) ? { ...row, phoneNumber } : row));
  if (!can(actor, 'results.view')) return students;
  const latest = await db.selectDistinctOn([assessmentAttempt.userId], {
    userId: assessmentAttempt.userId, attemptId: assessmentAttempt.id, closedAt: assessmentAttempt.closedAt, suggestsDirections: assessmentResult.suggestsDirections,
    leadingIds: assessmentResult.leadingCareerIds, names: sql`(select jsonb_object_agg(c ->> 'id', c ->> 'name') from jsonb_array_elements(${assessmentResult.result} -> 'groups') g, jsonb_array_elements(g -> 'careers') c)`,
    mode: sql`${assessmentResult.result} ->> 'mode'`,
  }).from(assessmentAttempt).innerJoin(assessmentResult, eq(assessmentResult.attemptId, assessmentAttempt.id)).innerJoin(userProfile, eq(userProfile.userId, assessmentAttempt.userId))
    .where(and(which, eq(assessmentAttempt.status, 'completed'))).orderBy(assessmentAttempt.userId, desc(assessmentAttempt.attemptNumber));
  const results = new Map(latest.map(({ userId, attemptId, closedAt, suggestsDirections, leadingIds, names, mode }) => [userId, {
    closedAt: closedAt.toISOString(), suggestsDirections, leading: leadingIds.map((id) => names[id]), isTest: isTestResult({ mode }),
    // Opens the single answers, which only a Super Admin may read.
    ...(isAdmin && { attemptId }),
  }]));
  const next = new Map();
  const now = new Date();
  for (const { userId, inProgress, waitUntil, exception } of isAdmin ? await readCooldowns(db, which, now) : []) {
    next.set(userId, {
      inProgress, waitUntil: waitUntil?.toISOString() ?? null, remaining: waitUntil && remainingText(waitUntil, now),
      exception: exception && { ...exception, createdAt: exception.createdAt.toISOString() },
    });
  }
  return students.map((student) => (seesAll(student) ? { ...student, result: results.get(student.userId) ?? null, ...(isAdmin && { next: next.get(student.userId) }) } : student));
}

/** Approves a waiting student, declines one, or removes an approved one from the college, if the actor may see those. */
export async function decideMembership(db, { actor, userId, input: { decision } }) {
  const from = decision === 'reject' && can(actor, 'students.view') ? ['pending', 'approved'] : ['pending'];
  return db.transaction(async (tx) => {
    const collegeStatus = decision === 'approve' ? 'approved' : 'rejected';
    const [changed] = await tx.update(userProfile).set({ collegeStatus, updatedAt: new Date() }).where(and(eq(userProfile.userId, userId), ownStudents(actor, ...from))).returning({ collegeId: userProfile.collegeId });
    if (!changed) throw notFound();
    await record(tx, actor, `membership.${decision}`, { targetUserId: userId, collegeId: changed.collegeId });
    return { collegeStatus };
  });
}

// --- The waiting time between two surveys (Super Admin). The rule itself is in cooldown.js ------------------------------

/**
 * Changes the number of days for everyone at once. A date that a student has already been shown moves with it. An unused
 * exception ends if its wait is over before or after the change, so that a higher number later does not bring it back.
 */
export async function changeCooldown(db, { actor, input: { days } }) {
  return db.transaction(async (tx) => {
    // One change at a time. Everyone else can still read.
    await tx.execute(sql`lock table ${assessmentSetting} in share row exclusive mode`);
    const from = await readCooldownDays(tx);
    if (from !== days) {
      await expireExceptions(tx);
      const values = { cooldownDays: days, updatedAt: new Date() };
      await tx.insert(assessmentSetting).values(values).onConflictDoUpdate({ target: assessmentSetting.id, set: values });
      await expireExceptions(tx);
      await record(tx, actor, 'cooldown.change', { details: { from, to: days } });
    }
    return { days };
  });
}

/** Lets a student who has to wait start one survey now. The lock is the same as for a start, so the two cannot overlap. */
export async function grantException(db, { actor, userId, input: { reason } }) {
  return db.transaction(async (tx) => {
    const which = and(eq(userProfile.userId, userId), eq(userProfile.role, 'student'));
    const [student] = await tx.select({ collegeId: userProfile.collegeId }).from(userProfile).where(which).for('update');
    if (!student) throw notFound();
    const [{ waitUntil, exception }] = await readCooldowns(tx, which);
    if (exception) throw refuse('CONFLICT', 'This student already has an exception that is not used yet.');
    if (!waitUntil) throw refuse('CONFLICT', 'This student does not have to wait, so no exception is needed.');
    const [{ id }] = await tx.insert(assessmentException).values({ userId, reason }).returning({ id: assessmentException.id });
    await record(tx, actor, 'exception.grant', { targetUserId: userId, collegeId: student.collegeId, details: { exceptionId: id, waitUntil: waitUntil.toISOString() } });
    return { id };
  });
}

/** Takes back an exception that is neither used nor expired. */
export async function revokeException(db, { actor, exceptionId }) {
  return db.transaction(async (tx) => {
    await expireExceptions(tx, { which: eq(assessmentException.id, exceptionId) });
    const [revoked] = await tx.update(assessmentException).set({ revokedAt: new Date() }).where(and(eq(assessmentException.id, exceptionId), isOpenException)).returning({ userId: assessmentException.userId });
    if (!revoked) {
      const [closed] = await tx.select({ id: assessmentException.id }).from(assessmentException).where(eq(assessmentException.id, exceptionId));
      throw closed ? refuse('CONFLICT', 'This exception is already used, revoked or expired.') : notFound();
    }
    await record(tx, actor, 'exception.revoke', { targetUserId: revoked.userId, details: { exceptionId } });
    return {};
  });
}

// --- The student's own profile ------------------------------------------------------------------------------------------

export async function readProfile(db, userId) {
  const [row] = await db.select({
    phoneNumber: studentProfile.phoneNumber, course: studentProfile.course, department: studentProfile.department, yearOfStudy: studentProfile.yearOfStudy,
    graduationYear: studentProfile.graduationYear, rollNumber: studentProfile.rollNumber, unlistedCollegeName: studentProfile.unlistedCollegeName,
    collegeId: userProfile.collegeId, collegeStatus: userProfile.collegeStatus, collegeName: college.name,
  }).from(studentProfile).innerJoin(userProfile, eq(userProfile.userId, studentProfile.userId)).leftJoin(college, eq(college.id, userProfile.collegeId)).where(eq(studentProfile.userId, userId));
  return row;
}

/** An invitation that this email could still accept. Such a person must not become a student by accident. */
export async function hasOpenInvitation(db, email) {
  const [{ open }] = await db.select({ open: count() }).from(invitation).where(and(eq(invitation.email, email.toLowerCase()), sql`${invitation.acceptedAt} is null and ${invitation.revokedAt} is null and ${invitation.expiresAt} > now()`));
  return open > 0;
}

/**
 * Creates or changes the student's profile. The role is always "student". The first save needs the consent to the current
 * notice. Choosing another college starts a new request, and the earlier college loses access at once.
 */
export async function saveProfile(db, { actor, input }) {
  const { name: _name, acceptedVersion, collegeId, ...details } = input;
  if (!actor.role && (await hasOpenInvitation(db, actor.email))) throw refuse('CONFLICT', 'You have an invitation. Please open the link in it instead.');
  const saved = db.transaction(async (tx) => {
    await tx.insert(userProfile).values({ userId: actor.userId, role: 'student' }).onConflictDoNothing();
    const [mine] = await tx.select({ role: userProfile.role, collegeId: userProfile.collegeId, collegeStatus: userProfile.collegeStatus }).from(userProfile).where(eq(userProfile.userId, actor.userId)).for('update');
    // It may have become a staff account a moment ago.
    if (mine.role !== 'student') throw notFound();
    const [existing] = await tx.select({ userId: studentProfile.userId }).from(studentProfile).where(eq(studentProfile.userId, actor.userId));
    if (!existing && !acceptedVersion) throw consentRequired();
    if (acceptedVersion) await saveConsent(tx, { userId: actor.userId, version: acceptedVersion });
    const keep = collegeId !== null && collegeId === mine.collegeId && mine.collegeStatus !== 'rejected';
    if (!keep) {
      if (collegeId !== null) {
        const [chosen] = await tx.select({ id: college.id }).from(college).where(and(eq(college.id, collegeId), eq(college.status, 'active')));
        if (!chosen) throw refuse('INVALID_REQUEST', 'Please choose a college from the list.');
      }
      await tx.update(userProfile).set({ collegeId, collegeStatus: collegeId === null ? null : 'pending', updatedAt: new Date() }).where(eq(userProfile.userId, actor.userId));
    }
    const now = new Date();
    await tx.insert(studentProfile).values({ userId: actor.userId, ...details })
      .onConflictDoUpdate({ target: studentProfile.userId, set: { ...details, updatedAt: now } });
    return { collegeStatus: keep ? mine.collegeStatus : collegeId === null ? null : 'pending' };
  });
  // The phone number is the only value here that must be unique.
  return saved.catch((error) => {
    throw isDuplicate(error) ? refuse('CONFLICT', 'This phone number already belongs to another account. Please check the number.') : error;
  });
}
