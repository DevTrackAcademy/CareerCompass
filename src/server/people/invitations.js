/**
 * Invitations: the only way to become a Super Admin or staff member. SERVER ONLY. The role, college and
 * permissions always come from the saved invitation, never from the person who accepts it.
 */
import { createHash, randomBytes } from 'node:crypto';
import { and, desc, eq, isNull, or, sql } from 'drizzle-orm';
import { LIST_LIMIT } from '../../lib/roles.js';
import { ServiceError } from '../../v2/server/assessmentService.ts';
import { appOrigin, callNeonAuth, loginNote } from '../auth.js';
import { college, invitation, neonUser, userProfile } from '../db/schema/index.js';
import { isDuplicate, notFound, record } from './people.js';

export const VALID_HOURS = 72;
const hash = (token) => createHash('sha256').update(token).digest('hex');
const open = () => and(isNull(invitation.acceptedAt), isNull(invitation.revokedAt));
const refuse = (code, message) => new ServiceError(code, message);
const invalid = () => refuse('INVITATION_INVALID', 'This invitation link is no longer valid. Please ask for a new one.');

/**
 * Invites a staff member to a college, or another Super Admin. `input` comes from parseInvitation. `actor` is null for
 * scripts/invite-super-admin.js, which invites the first Super Admin. Returns the link, which cannot be shown again.
 */
export async function createInvitation(db, { actor, input }) {
  const { name, email, ...grant } = input;
  const token = randomBytes(32).toString('base64url');
  try {
    const saved = await db.transaction(async (tx) => {
      if (grant.collegeId) {
        const [target] = await tx.select({ id: college.id }).from(college).where(and(eq(college.id, grant.collegeId), eq(college.status, 'active')));
        if (!target) throw notFound();
      }
      const [taken] = await tx.select({ role: userProfile.role }).from(neonUser).innerJoin(userProfile, eq(userProfile.userId, neonUser.id)).where(eq(neonUser.email, email));
      if (taken?.role === 'staff') throw refuse('CONFLICT', 'This person is a staff member now. Please remove them from the staff first, and then invite them.');
      if (taken) throw refuse('CONFLICT', 'This email already has a DevTrack account. Please use another email.');
      // A new invitation replaces an expired one, and an earlier one from the same place.
      const same = and(eq(invitation.role, grant.role), grant.collegeId ? eq(invitation.collegeId, grant.collegeId) : isNull(invitation.collegeId));
      await tx.update(invitation).set({ revokedAt: sql`now()` }).where(and(eq(invitation.email, email), open(), or(same, sql`${invitation.expiresAt} <= now()`)));
      const [row] = await tx.insert(invitation).values({ email, name, ...grant, tokenHash: hash(token), invitedBy: actor?.userId ?? null, expiresAt: sql`now() + make_interval(hours => ${VALID_HOURS})` }).returning({ id: invitation.id });
      await record(tx, actor, 'invitation.create', { collegeId: grant.collegeId, details: { invitationId: row.id, role: grant.role } });
      return row;
    });
    // After "#", so that the secret never reaches a server log or another site.
    return { id: saved.id, link: `${appOrigin()}/invite#${token}` };
  } catch (error) {
    throw isDuplicate(error) ? refuse('CONFLICT', 'This person already has an open invitation.') : error;
  }
}

export const listInvitations = (db) => db.select({
  id: invitation.id, name: invitation.name, email: invitation.email, role: invitation.role, collegeName: college.name, permissions: invitation.permissions,
  expired: sql`${invitation.expiresAt} <= now()`,
}).from(invitation).leftJoin(college, eq(college.id, invitation.collegeId)).where(open()).orderBy(desc(invitation.createdAt)).limit(LIST_LIMIT);

export async function revokeInvitation(db, { actor, invitationId }) {
  return db.transaction(async (tx) => {
    const [row] = await tx.update(invitation).set({ revokedAt: sql`now()` }).where(and(eq(invitation.id, invitationId), open())).returning({ role: invitation.role, collegeId: invitation.collegeId });
    if (!row) throw notFound();
    await record(tx, actor, 'invitation.revoke', { collegeId: row.collegeId, details: { invitationId, role: row.role } });
    return {};
  });
}

async function find(db, token) {
  const [row] = await db.select({
    id: invitation.id, email: invitation.email, name: invitation.name, role: invitation.role, collegeId: invitation.collegeId, permissions: invitation.permissions, collegeName: college.name,
  }).from(invitation).leftJoin(college, eq(college.id, invitation.collegeId))
    .where(and(eq(invitation.tokenHash, hash(token)), open(), sql`${invitation.expiresAt} > now()`, or(isNull(invitation.collegeId), eq(college.status, 'active'))));
  if (!row) throw invalid();
  return row;
}

/** What the invited person sees before accepting. `hasAccount` is told only to someone who holds the secret link. */
export async function readInvitation(db, { token }) {
  const { email, name, role, collegeName } = await find(db, token);
  const [account] = await db.select({ id: neonUser.id }).from(neonUser).where(eq(neonUser.email, email));
  return { email, name, role, collegeName, hasAccount: Boolean(account) };
}

/**
 * Gives the invited person their role. It first logs in to Neon Auth with the invited email and the password just
 * typed. That is on purpose: Neon Auth keeps the FIRST password when an email is registered twice, so someone else could
 * have registered this email before, and the emailed code alone would then open an account with THEIR password.
 */
export async function acceptInvitation(db, { request, input: { token, password } }) {
  const invited = await find(db, token);
  const login = await callNeonAuth(request, 'sign-in/email', { email: invited.email, password });
  if (!login.ok) {
    if (login.status === 429) throw refuse('RATE_LIMITED', 'Too many attempts. Please wait a minute and try again.');
    if (login.code === 'EMAIL_NOT_VERIFIED') throw refuse('EMAIL_NOT_VERIFIED', 'Please enter the code from your email first.');
    throw refuse('WRONG_PASSWORD', 'This password does not belong to the account.');
  }
  await db.transaction(async (tx) => {
    const [person] = await tx.select({ id: neonUser.id }).from(neonUser).where(and(eq(neonUser.id, login.data.user.id), eq(neonUser.email, invited.email), eq(neonUser.emailVerified, true)));
    if (!person) throw invalid();
    const [used] = await tx.update(invitation).set({ acceptedAt: sql`now()` }).where(and(eq(invitation.id, invited.id), open(), sql`${invitation.expiresAt} > now()`)).returning({ id: invitation.id });
    if (!used) throw invalid();
    const { role, collegeId, permissions } = invited;
    const [created] = await tx.insert(userProfile).values({ userId: person.id, role, collegeId, collegeStatus: collegeId ? 'approved' : null, permissions }).onConflictDoNothing().returning({ userId: userProfile.userId });
    if (!created) throw refuse('CONFLICT', 'This email already has a DevTrack account.');
    await record(tx, { userId: person.id }, 'invitation.accept', { collegeId, targetUserId: person.id, details: { invitationId: invited.id, role } });
  });
  return { role: invited.role, cookies: [...login.cookies, loginNote('password', login.data.token)] };
}
