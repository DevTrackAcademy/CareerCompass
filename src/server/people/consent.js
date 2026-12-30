/**
 * The consent notice for students. SERVER ONLY: a page gets the text and its version together, and sends the version back.
 * Every acceptance is one row in student_consent, which is never changed. Only a student who has accepted the current
 * version can start a survey. Everything that was started or finished before stays open.
 */
import { and, eq } from 'drizzle-orm';
import { ServiceError } from '../../v2/server/assessmentService.ts';
import { studentConsent } from '../db/schema/index.js';
import { NOTICES, TERMS_VERSION } from './notices.js';

export { NOTICES, TERMS_VERSION };
/** What the pages show. */
export const currentNotice = () => ({ version: TERMS_VERSION, text: NOTICES[TERMS_VERSION] });

export const consentRequired = () => new ServiceError('CONSENT_REQUIRED', 'Please read and accept the current consent notice first.');

/** Whether this student has accepted the current notice. */
export async function hasConsent(db, userId) {
  const rows = await db.select({ version: studentConsent.termsVersion }).from(studentConsent).where(and(eq(studentConsent.userId, userId), eq(studentConsent.termsVersion, TERMS_VERSION)));
  return rows.length > 0;
}

/**
 * Saves that this student accepts `version`, the one their page showed. Accepting it again keeps the first time.
 */
export async function saveConsent(db, { userId, version }) {
  if (version !== TERMS_VERSION) throw new ServiceError('CONFLICT', 'The consent notice has changed. Please reload this page and read it again.');
  await db.insert(studentConsent).values({ userId, termsVersion: version }).onConflictDoNothing();
  return { version };
}
