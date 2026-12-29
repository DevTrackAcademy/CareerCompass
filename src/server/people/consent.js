/**
 * The consent notice for students. SERVER ONLY: a page gets the text and its version together, and sends the version back.
 * Every acceptance is one row in student_consent, which is never changed. Only a student who has accepted the current
 * version can start a survey. Everything that was started or finished before stays open.
 */
import { and, eq } from 'drizzle-orm';
import { ServiceError } from '../../v2/server/assessmentService.ts';
import { assessmentMode } from '../assessment/engine.js';
import { studentConsent } from '../db/schema/index.js';

/**
 * Every notice that was ever shown. Never change or remove one: without its text, a saved version proves nothing. A new
 * text gets a new version. "draft-" means that it has no privacy and legal approval; see onboardingOpen.
 */
export const NOTICES = {
  'draft-2026-12-27':
    'I am 18 or older. DevTrack Academy may store these details and my survey answers to show me career directions. If I choose a college from the list, it sees my name, email and study details to confirm that I study there. After that it can also see my phone number and my survey results, but never my single answers.',
  'draft-2026-12-28':
    'I am 18 or older. DevTrack Academy may store my profile details and survey answers to provide career recommendations. My college may access my profile details and survey results. Authorized DevTrack Academy administrators may access my survey results and, when necessary for platform administration or support, my individual answers. Each access to individual answers is recorded.',
};
export const TERMS_VERSION = 'draft-2026-12-28';
/** What the pages show. */
export const currentNotice = () => ({ version: TERMS_VERSION, text: NOTICES[TERMS_VERSION] });

/** Nobody can register as a student with a draft notice, except in the development demonstration. */
export const onboardingOpen = (version = TERMS_VERSION) => assessmentMode() === 'demonstration' || !version.startsWith('draft-');
export const ONBOARDING_CLOSED = 'Student accounts are not open yet. Please come back later.';
export const onboardingClosed = () => new ServiceError('REGISTRATION_CLOSED', ONBOARDING_CLOSED);

export const consentRequired = () => new ServiceError('CONSENT_REQUIRED', 'Please read and accept the current consent notice first.');

/** Whether this student has accepted the current notice. */
export async function hasConsent(db, userId) {
  const rows = await db.select({ version: studentConsent.termsVersion }).from(studentConsent).where(and(eq(studentConsent.userId, userId), eq(studentConsent.termsVersion, TERMS_VERSION)));
  return rows.length > 0;
}

/**
 * Saves that this student accepts `version`, the one their page showed. Accepting it again keeps the first time. Every new
 * student comes through here, so this also keeps registration closed.
 */
export async function saveConsent(db, { userId, version }) {
  if (!onboardingOpen()) throw onboardingClosed();
  if (version !== TERMS_VERSION) throw new ServiceError('CONFLICT', 'The consent notice has changed. Please reload this page and read it again.');
  await db.insert(studentConsent).values({ userId, termsVersion: version }).onConflictDoNothing();
  return { version };
}
