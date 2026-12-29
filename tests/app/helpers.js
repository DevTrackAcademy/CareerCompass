/** A real PostgreSQL (PGlite) in memory, built by the actual migration files. No network and no credentials. */
import { randomUUID } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import * as schema from '../../src/server/db/schema/index.js';
import { ensureRelease, startAttempt } from '../../src/server/assessment/store.js';
import { TERMS_VERSION } from '../../src/server/people/consent.js';
import { NEON_TABLES } from './fake-neon-auth.js';

export const DAY = 24 * 60 * 60 * 1000;
export const START = new Date('2027-01-01T00:00:00Z');
export const day = (n) => new Date(START.getTime() + n * DAY);
/** When the students below accepted the consent notice. */
export const ACCEPTED = new Date('2026-12-01T00:00:00Z');

export async function createDatabase() {
  const client = new PGlite();
  const db = drizzle(client, { schema });
  // Neon creates its own tables before our migrations run.
  await client.exec(NEON_TABLES);
  await migrate(db, { migrationsFolder: './migrations' });
  return { client, db };
}

/** One number belongs to one account only. */
let phones = 9_000_000_000;
export const newPhone = () => `+91${++phones}`;
const PROFILE = { course: 'B.Tech', department: 'Computer Science', yearOfStudy: 2, graduationYear: 2028 };

/**
 * Someone with a confirmed email and a role. `role: null` leaves out the profile, as right after registration. `consent`
 * is the version of the notice that a student has accepted.
 */
export async function addUser(db, { name = 'Test Person', email, emailVerified = true, role = 'student', details = {}, consent = TERMS_VERSION, ...profile } = {}) {
  const id = randomUUID();
  await db.insert(schema.neonUser).values({ id, name, email: email ?? `${id}@example.com`, emailVerified });
  if (role) await db.insert(schema.userProfile).values({ userId: id, role, ...(profile.collegeId && { collegeStatus: 'approved' }), ...profile });
  if (role === 'student') {
    await db.insert(schema.studentProfile).values({ userId: id, phoneNumber: newPhone(), ...PROFILE, ...details });
    if (consent) await db.insert(schema.studentConsent).values({ userId: id, termsVersion: consent, acceptedAt: ACCEPTED });
  }
  return id;
}

export async function addCollege(db, values = {}) {
  const [{ id }] = await db.insert(schema.college).values({ name: `College ${randomUUID()}`, city: 'Pune', ...values }).returning({ id: schema.college.id });
  return id;
}

export const addRelease = (db, values = {}) => ensureRelease(db, {
  fingerprint: randomUUID(), engineVersion: 'v1', compatibilityKey: 'same-wording-apart', mode: 'demonstration', policyHash: 'p', componentHashes: {}, bankVersion: 'test-bank', ...values,
});

export const begin = (db, userId, releaseId, now = START) => startAttempt(db, { userId, releaseId, attempt: { id: randomUUID(), seed: 'seed' }, termsVersion: TERMS_VERSION, now });

export const RESULT = { suggestsDirections: true, groups: [{ id: 'leading_stronger', careers: [{ id: 'data-scientist' }] }, { id: 'less_reflected', careers: [{ id: 'devops-engineer' }] }] };

/** PostgreSQL's own message, which Drizzle keeps as the cause. */
export async function databaseError(promise) {
  try {
    await promise;
  } catch (error) {
    return `${error.message} ${error.cause?.message ?? ''}`;
  }
  return 'no error';
}
