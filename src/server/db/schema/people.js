/**
 * Who may do what. Neon Auth proves who someone is; these tables decide their role and college. Names, emails and
 * "email verified" stay only in Neon Auth (neon-auth.js). Triggers in migrations/0001_rules.sql protect the audit log.
 */
import { sql } from 'drizzle-orm';
import { check, index, pgTable, primaryKey, smallint, text, timestamp, unique, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { neonUser } from './neon-auth.js';

const time = (name) => timestamp(name, { withTimezone: true });
const created = () => time('created_at').notNull().defaultNow();
const updated = () => time('updated_at').notNull().defaultNow();
const permissions = () => text('permissions').array().notNull().default(sql`'{}'::text[]`);
// Written out, because a rule in the database cannot read src/lib/roles.js. A test compares the two.
const KNOWN_PERMISSIONS = sql.raw(`array['students.view', 'students.approve', 'results.view']::text[]`);

export const college = pgTable('college', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  city: text('city').notNull(),
  status: text('status').notNull().default('active'),
  createdAt: created(),
  updatedAt: updated(),
}, (t) => [
  uniqueIndex('college_name_city_idx').on(sql`lower(${t.name})`, sql`lower(${t.city})`),
  check('college_name_check', sql`char_length(${t.name}) between 2 and 200`),
  check('college_city_check', sql`char_length(${t.city}) between 2 and 100`),
  check('college_status_check', sql`${t.status} in ('active', 'suspended')`),
]);

/** One person has one role and at most one college. */
export const userProfile = pgTable('user_profile', {
  userId: uuid('user_id').primaryKey().references(() => neonUser.id, { onDelete: 'cascade' }),
  role: text('role').notNull(),
  status: text('status').notNull().default('active'),
  collegeId: uuid('college_id').references(() => college.id, { onDelete: 'restrict' }),
  // Students choose a college and wait for approval. Staff get theirs from an invitation, and a Super Admin can change it.
  collegeStatus: text('college_status'),
  permissions: permissions(),
  createdAt: created(),
  updatedAt: updated(),
}, (t) => [
  index('user_profile_college_idx').on(t.collegeId, t.role, t.collegeStatus),
  check('user_profile_role_check', sql`${t.role} in ('super_admin', 'staff', 'student')`),
  check('user_profile_status_check', sql`${t.status} in ('active', 'suspended')`),
  check('user_profile_college_status_check', sql`${t.collegeStatus} in ('pending', 'approved', 'rejected')`),
  check('user_profile_college_pair_check', sql`(${t.collegeId} is null) = (${t.collegeStatus} is null)`),
  check('user_profile_role_college_check', sql`case ${t.role} when 'super_admin' then ${t.collegeId} is null when 'student' then true else ${t.collegeId} is not null and ${t.collegeStatus} = 'approved' end`),
  check('user_profile_permissions_check', sql`${t.permissions} <@ ${KNOWN_PERMISSIONS} and (${t.role} = 'staff' or cardinality(${t.permissions}) = 0)`),
]);

/**
 * Exists once the student has completed their profile. "Student" is the role of everyone who takes the survey. Someone who
 * does not study at a college has none of the study details.
 */
export const studentProfile = pgTable('student_profile', {
  userId: uuid('user_id').primaryKey().references(() => userProfile.userId, { onDelete: 'cascade' }),
  // As typed by the student. NOT verified and never used to log in. One number belongs to one account only.
  phoneNumber: text('phone_number').notNull(),
  course: text('course'),
  department: text('department'),
  yearOfStudy: smallint('year_of_study'),
  graduationYear: smallint('graduation_year'),
  rollNumber: text('roll_number'),
  unlistedCollegeName: text('unlisted_college_name'),
  createdAt: created(),
  updatedAt: updated(),
}, (t) => [
  uniqueIndex('student_profile_phone_idx').on(t.phoneNumber),
  check('student_profile_phone_check', sql`${t.phoneNumber} ~ '^\\+[1-9][0-9]{7,14}$'`),
  // All of the study details, or nothing about a college at all.
  check('student_profile_study_check', sql`num_nonnulls(${t.course}, ${t.department}, ${t.yearOfStudy}, ${t.graduationYear}) = 4 or num_nonnulls(${t.course}, ${t.department}, ${t.yearOfStudy}, ${t.graduationYear}, ${t.rollNumber}, ${t.unlistedCollegeName}) = 0`),
  check('student_profile_course_check', sql`char_length(${t.course}) between 2 and 100`),
  check('student_profile_department_check', sql`char_length(${t.department}) between 2 and 100`),
  check('student_profile_year_check', sql`${t.yearOfStudy} between 1 and 6`),
  check('student_profile_graduation_check', sql`${t.graduationYear} between 2000 and 2100`),
  check('student_profile_roll_check', sql`char_length(${t.rollNumber}) between 1 and 50`),
  check('student_profile_unlisted_check', sql`char_length(${t.unlistedCollegeName}) between 2 and 200`),
]);

/**
 * Which consent notice a student accepted, and when. One row for each version, so an earlier one stays when the notice
 * changes. The texts are in src/server/people/notices.js. Rows never change; they go only with the whole account.
 */
export const studentConsent = pgTable('student_consent', {
  userId: uuid('user_id').notNull().references(() => userProfile.userId, { onDelete: 'cascade' }),
  termsVersion: text('terms_version').notNull(),
  acceptedAt: time('accepted_at').notNull().defaultNow(),
}, (t) => [
  primaryKey({ name: 'student_consent_pk', columns: [t.userId, t.termsVersion] }),
  check('student_consent_version_check', sql`char_length(${t.termsVersion}) between 1 and 40`),
]);

/** The only way to become a Super Admin or staff member. */
export const invitation = pgTable('invitation', {
  id: uuid('id').primaryKey().defaultRandom(),
  email: text('email').notNull(),
  name: text('name').notNull(),
  role: text('role').notNull(),
  collegeId: uuid('college_id').references(() => college.id, { onDelete: 'cascade' }),
  permissions: permissions(),
  // SHA-256 of the secret in the link. The secret itself is shown once and never stored.
  tokenHash: text('token_hash').notNull(),
  invitedBy: uuid('invited_by').references(() => userProfile.userId, { onDelete: 'set null' }),
  createdAt: created(),
  expiresAt: time('expires_at').notNull(),
  acceptedAt: time('accepted_at'),
  revokedAt: time('revoked_at'),
}, (t) => [
  unique('invitation_token_unique').on(t.tokenHash),
  uniqueIndex('invitation_one_open_idx').on(t.email).where(sql`${t.acceptedAt} is null and ${t.revokedAt} is null`),
  index('invitation_college_idx').on(t.collegeId, t.createdAt),
  index('invitation_invited_by_idx').on(t.invitedBy),
  check('invitation_email_check', sql`${t.email} = lower(${t.email}) and char_length(${t.email}) <= 254`),
  check('invitation_name_check', sql`char_length(${t.name}) between 1 and 100`),
  check('invitation_role_check', sql`${t.role} in ('super_admin', 'staff')`),
  check('invitation_college_check', sql`(${t.role} = 'super_admin') = (${t.collegeId} is null)`),
  check('invitation_permissions_check', sql`${t.permissions} <@ ${KNOWN_PERMISSIONS} and (${t.role} = 'staff' or cardinality(${t.permissions}) = 0)`),
  check('invitation_closed_check', sql`num_nonnulls(${t.acceptedAt}, ${t.revokedAt}) <= 1`),
]);
