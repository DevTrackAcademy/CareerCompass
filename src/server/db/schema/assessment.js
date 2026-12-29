/**
 * Assessment, feedback and audit tables. Triggers in migrations/0001_rules.sql also protect releases, answers,
 * results and the audit log from being changed.
 */
import { sql } from 'drizzle-orm';
import { bigint, boolean, check, customType, foreignKey, index, integer, jsonb, pgTable, primaryKey, smallint, text, timestamp, unique, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { neonUser } from './neon-auth.js';
import { college, studentConsent, userProfile } from './people.js';
import { MAX_COOLDOWN_DAYS, MAX_REASON_LENGTH, MIN_REASON_LENGTH } from '../../../lib/cooldown.js';

const time = (name) => timestamp(name, { withTimezone: true });
/** A list of short texts in a text column, one per line. */
const lines = customType({ dataType: () => 'text', toDriver: (list) => list.join('\n'), fromDriver: (text) => (text === '' ? [] : text.split('\n')) });

/** Which bank, rules and engine an attempt used. Only names and hashes: the questions themselves are never stored here. */
export const assessmentRelease = pgTable('assessment_release', {
  id: uuid('id').primaryKey().defaultRandom(),
  // The engine's own hash of its data (buildDataManifest). It does not cover engine code; engineVersion does.
  fingerprint: text('fingerprint').notNull(),
  engineVersion: text('engine_version').notNull(),
  // Equal keys mean that only question wording differs (src/server/assessment/compatibility.js).
  compatibilityKey: text('compatibility_key').notNull(),
  bankVersion: text('bank_version').notNull(),
  mode: text('mode').notNull(),
  policyHash: text('policy_hash').notNull(),
  componentHashes: jsonb('component_hashes').notNull(),
  createdAt: time('created_at').notNull().defaultNow(),
}, (t) => [
  unique('assessment_release_version_unique').on(t.fingerprint, t.engineVersion),
  check('assessment_release_mode_check', sql`${t.mode} in ('student', 'demonstration')`),
]);

export const assessmentAttempt = pgTable('assessment_attempt', {
  // The engine's session ID.
  id: uuid('id').primaryKey(),
  userId: uuid('user_id').notNull().references(() => userProfile.userId, { onDelete: 'cascade' }),
  releaseId: uuid('release_id').notNull().references(() => assessmentRelease.id, { onDelete: 'restrict' }),
  attemptNumber: integer('attempt_number').notNull(),
  status: text('status').notNull().default('in_progress'),
  // CONFIDENTIAL: with the bank, the seed predicts the question order.
  seed: text('seed').notNull(),
  answerCount: smallint('answer_count').notNull().default(0),
  // The engine's own consent text, which exists only in student mode. Not the notice below.
  consentVersion: text('consent_version'),
  // The consent notice that this student had accepted when the attempt began.
  termsVersion: text('terms_version').notNull(),
  createdAt: time('created_at').notNull(),
  updatedAt: time('updated_at').notNull(),
  // Last activity plus 30 days. It only matters while the attempt is in progress.
  expiresAt: time('expires_at').notNull(),
  // When the attempt stopped being in progress, for whatever reason.
  closedAt: time('closed_at'),
  answersPurgedAt: time('answers_purged_at'),
}, (t) => [
  unique('assessment_attempt_number_unique').on(t.userId, t.attemptNumber),
  // The database itself refuses an attempt of someone who has not accepted that notice.
  foreignKey({ name: 'assessment_attempt_consent_fk', columns: [t.userId, t.termsVersion], foreignColumns: [studentConsent.userId, studentConsent.termsVersion] }),
  uniqueIndex('assessment_attempt_one_active_idx').on(t.userId).where(sql`${t.status} = 'in_progress'`),
  index('assessment_attempt_user_created_idx').on(t.userId, t.createdAt),
  index('assessment_attempt_status_closed_idx').on(t.status, t.closedAt),
  index('assessment_attempt_expiry_idx').on(t.expiresAt).where(sql`${t.status} = 'in_progress'`),
  index('assessment_attempt_release_idx').on(t.releaseId),
  check('assessment_attempt_status_check', sql`${t.status} in ('in_progress', 'completed', 'stopped_early', 'expired', 'superseded')`),
  check('assessment_attempt_number_check', sql`${t.attemptNumber} >= 1`),
  check('assessment_attempt_answer_count_check', sql`${t.answerCount} between 0 and 50`),
  check('assessment_attempt_closed_check', sql`(${t.status} = 'in_progress') = (${t.closedAt} is null)`),
  // Answers behind a result are never purged.
  check('assessment_attempt_purge_check', sql`${t.answersPurgedAt} is null or ${t.status} in ('expired', 'superseded')`),
]);

export const assessmentAnswer = pgTable('assessment_answer', {
  attemptId: uuid('attempt_id').notNull().references(() => assessmentAttempt.id, { onDelete: 'cascade' }),
  position: smallint('position').notNull(),
  // The release whose wording the student saw. It can differ from the attempt's current release.
  releaseId: uuid('release_id').notNull().references(() => assessmentRelease.id, { onDelete: 'restrict' }),
  itemId: text('item_id').notNull(),
  status: text('status').notNull(),
  category: smallint('category'),
  optionId: text('option_id'),
  answeredAt: time('answered_at').notNull(),
}, (t) => [
  primaryKey({ name: 'assessment_answer_pk', columns: [t.attemptId, t.position] }),
  unique('assessment_answer_item_unique').on(t.attemptId, t.itemId),
  index('assessment_answer_release_idx').on(t.releaseId),
  check('assessment_answer_position_check', sql`${t.position} between 0 and 49`),
  check('assessment_answer_status_check', sql`${t.status} in ('answered', 'skipped', 'not_tried_yet')`),
  // Answered: a rating category or an option, never both. Otherwise: neither.
  check('assessment_answer_value_check', sql`num_nonnulls(${t.category}, ${t.optionId}) = case when ${t.status} = 'answered' then 1 else 0 end`),
]);

export const assessmentResult = pgTable('assessment_result', {
  attemptId: uuid('attempt_id').primaryKey().references(() => assessmentAttempt.id, { onDelete: 'cascade' }),
  // The engine's student-safe ResultView, unchanged, and beside its fields `stageInsights` (allInsights in insight.js).
  // Results from before 2026-12-28 have none.
  result: jsonb('result').notNull(),
  // Copied from the result so that admin pages can filter and count.
  suggestsDirections: boolean('suggests_directions').notNull(),
  leadingCareerIds: text('leading_career_ids').array().notNull(),
  createdAt: time('created_at').notNull(),
}, (t) => [index('assessment_result_careers_idx').using('gin', t.leadingCareerIds)]);

export const feedback = pgTable('feedback', {
  attemptId: uuid('attempt_id').primaryKey(),
  responseType: text('response_type').notNull(),
  preferredCareerIds: text('preferred_career_ids').array().notNull().default(sql`'{}'::text[]`),
  // The column was made for free text, which the feedback no longer has. It now holds only career roles (src/lib/career-roles.js).
  suggestedRoles: lines('notes').notNull().default(sql`''`),
  createdAt: time('created_at').notNull().defaultNow(),
  updatedAt: time('updated_at').notNull().defaultNow(),
}, (t) => [
  // Points at the result, not the attempt: there is no feedback without a result.
  foreignKey({ name: 'feedback_result_fk', columns: [t.attemptId], foreignColumns: [assessmentResult.attemptId] }).onDelete('cascade'),
  index('feedback_type_created_idx').on(t.responseType, t.createdAt),
  index('feedback_careers_idx').using('gin', t.preferredCareerIds),
  check('feedback_response_type_check', sql`${t.responseType} in ('aligned', 'partial', 'different', 'general_preference')`),
  check('feedback_notes_check', sql`char_length(${t.suggestedRoles}) <= 2000`),
]);

/** What a Super Admin can set for all surveys. It has one row, or none while the defaults apply (src/lib/cooldown.js). */
export const assessmentSetting = pgTable('assessment_setting', {
  id: smallint('id').primaryKey().default(1),
  cooldownDays: smallint('cooldown_days').notNull(),
  updatedAt: time('updated_at').notNull().defaultNow(),
}, (t) => [
  check('assessment_setting_one_row_check', sql`${t.id} = 1`),
  check('assessment_setting_cooldown_check', sql`${t.cooldownDays} between 0 and ${sql.raw(String(MAX_COOLDOWN_DAYS))}`),
]);

/**
 * Lets one student start one survey before the waiting time is over. It is open until that survey starts (`attemptId`),
 * a Super Admin takes it back, or the waiting time ends (both `revokedAt`; the audit log says which). Who did what is in
 * the audit log; the reason is only here, so that it is deleted with the account.
 */
export const assessmentException = pgTable('assessment_exception', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').notNull().references(() => userProfile.userId, { onDelete: 'cascade' }),
  reason: text('reason').notNull(),
  createdAt: time('created_at').notNull().defaultNow(),
  // The survey that used it up.
  attemptId: uuid('attempt_id').references(() => assessmentAttempt.id, { onDelete: 'cascade' }),
  revokedAt: time('revoked_at'),
}, (t) => [
  unique('assessment_exception_attempt_unique').on(t.attemptId),
  uniqueIndex('assessment_exception_one_open_idx').on(t.userId).where(sql`${t.attemptId} is null and ${t.revokedAt} is null`),
  index('assessment_exception_user_idx').on(t.userId, t.createdAt),
  check('assessment_exception_reason_check', sql`char_length(${t.reason}) between ${sql.raw(String(MIN_REASON_LENGTH))} and ${sql.raw(String(MAX_REASON_LENGTH))}`),
  check('assessment_exception_closed_check', sql`num_nonnulls(${t.attemptId}, ${t.revokedAt}) <= 1`),
]);

/**
 * Who did what. Rows are only added; the clean-up may remove them after 3 years. Links are cleared when a login, college
 * or attempt is deleted. People are linked by their login, not their profile, because taking a role away deletes the
 * profile, and the log must still say what that person did.
 */
export const auditLog = pgTable('audit_log', {
  id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
  // Empty when a script did it, or when that login was deleted.
  actorUserId: uuid('actor_user_id').references(() => neonUser.id, { onDelete: 'set null' }),
  action: text('action').notNull(),
  collegeId: uuid('college_id').references(() => college.id, { onDelete: 'set null' }),
  targetUserId: uuid('target_user_id').references(() => neonUser.id, { onDelete: 'set null' }),
  attemptId: uuid('attempt_id').references(() => assessmentAttempt.id, { onDelete: 'set null' }),
  // Extra facts, never personal data.
  details: jsonb('details').notNull().default({}),
  createdAt: time('created_at').notNull().defaultNow(),
}, (t) => [
  index('audit_log_actor_idx').on(t.actorUserId, t.createdAt),
  index('audit_log_target_idx').on(t.targetUserId, t.createdAt),
  index('audit_log_college_idx').on(t.collegeId, t.createdAt),
  index('audit_log_attempt_idx').on(t.attemptId),
  check('audit_log_action_check', sql`${t.action} in ('college.create', 'college.suspend', 'college.reinstate', 'invitation.create', 'invitation.revoke', 'invitation.accept', 'user.suspend', 'user.reinstate', 'user.permissions', 'user.college', 'user.remove', 'membership.approve', 'membership.reject', 'answers.view', 'cooldown.change', 'exception.grant', 'exception.revoke', 'exception.use')`),
]);
