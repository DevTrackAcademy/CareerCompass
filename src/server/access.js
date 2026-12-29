/**
 * What a person may do. SERVER ONLY. Every page (session.js) and every API route (api.js) asks here, on every request.
 * One query reads the session, role, college and permissions, so logging out, suspending someone or changing a role
 * works at once. Nothing here comes from the request except the login cookie.
 */
import { and, eq, gt, isNull, or, sql } from 'drizzle-orm';
import { homeOf } from '../lib/roles.js';
import { beganWith, readSession } from './auth.js';
import { college, neonAccount, neonSession, neonUser, studentProfile, userProfile } from './db/schema/index.js';

/**
 * Neon ends a session that an administrator opened as someone else after an hour. Whoever holds it can ask Neon directly to
 * renew it, so its start counts here. A login without "remember me" cannot be checked like this: Neon marks it only in a
 * cookie. Our own login does not offer it.
 */
const isWithinItsHour = or(isNull(neonSession.impersonatedBy), gt(neonSession.createdAt, sql`now() - interval '1 hour'`));

/** The signed-in person, or null. */
export async function loadActor(db, headers) {
  const session = await readSession(headers);
  if (!session) return null;
  const [row] = await db.select({
    token: neonSession.token,
    userId: neonUser.id,
    // Neon does not limit the length of a name.
    name: sql`left(${neonUser.name}, 100)`,
    email: neonUser.email,
    emailVerified: neonUser.emailVerified,
    role: userProfile.role,
    status: userProfile.status,
    permissions: userProfile.permissions,
    collegeId: userProfile.collegeId,
    collegeStatus: userProfile.collegeStatus,
    collegeName: college.name,
    collegeActive: sql`${college.status} = 'active'`,
    hasStudentProfile: sql`${studentProfile.userId} is not null`,
    otherLogins: sql`array(select a."providerId" from ${neonAccount} a where a."userId" = ${neonUser.id} and a."providerId" <> 'credential' order by 1)`,
    hasPassword: sql`exists(select 1 from ${neonAccount} a where a."userId" = ${neonUser.id} and a."providerId" = 'credential')`,
  }).from(neonSession)
    .innerJoin(neonUser, eq(neonUser.id, neonSession.userId))
    .leftJoin(userProfile, eq(userProfile.userId, neonUser.id))
    .leftJoin(college, eq(college.id, userProfile.collegeId))
    .leftJoin(studentProfile, eq(studentProfile.userId, neonUser.id))
    .where(and(eq(neonSession.id, session.sessionId), eq(neonSession.userId, session.userId), gt(neonSession.expiresAt, sql`now()`), isWithinItsHour));
  if (!row) return null;
  const { token, ...actor } = row;
  return { ...actor, passwordLogin: beganWith(headers, 'password', token), codeLogin: beganWith(headers, 'code', token) };
}

/** Why a signed-in person cannot go on, or null. The first reason counts. */
export function problemOf(actor) {
  if (!actor.emailVerified) return 'EMAIL_NOT_VERIFIED';
  if (actor.role && actor.status !== 'active') return 'SUSPENDED';
  // Students have no passwords. Anyone can register someone else's email at Neon directly, with a password of their own.
  // Neon refused that password after the owner's first login with a code (tests/e2e/auth.mjs), but we do not rely on it:
  // an account with a password opens only with a code.
  if ((!actor.role || actor.role === 'student') && actor.hasPassword && !actor.codeLogin) return 'CODE_ONLY';
  if (!actor.role) return 'PROFILE_INCOMPLETE';
  if (actor.role === 'student') return actor.hasStudentProfile ? null : 'PROFILE_INCOMPLETE';
  // Neon Auth cannot limit login methods per person, so a role with access to other people's data is checked here. Both
  // rules are needed: without the first, a Google session would work as soon as the Google login is removed.
  if (!actor.passwordLogin || actor.otherLogins.length > 0) return 'PASSWORD_ONLY';
  if (actor.role === 'staff' && !actor.collegeActive) return 'COLLEGE_SUSPENDED';
  return null;
}

/** The page that a signed-in person belongs on. */
export function destinationOf(actor) {
  const problem = problemOf(actor);
  if (problem === 'PROFILE_INCOMPLETE') return '/onboarding';
  return problem ? '/account' : homeOf(actor.role);
}

/** A Super Admin may see and approve the students of every college, with their results. Staff may do what they were given. */
export const can = (actor, permission) => actor.role === 'super_admin' || (actor.role === 'staff' && actor.permissions.includes(permission));
