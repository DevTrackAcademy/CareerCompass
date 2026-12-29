/** Checks the shape of untrusted request bodies. Each function returns the checked input, or undefined. Unknown fields are refused. */
import { MAX_COOLDOWN_DAYS, MAX_REASON_LENGTH, MIN_REASON_LENGTH } from '../../lib/cooldown.js';
import { parsePhone } from '../../lib/phone.js';
import { PERMISSION_IDS } from '../../lib/roles.js';

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const only = (body, ...keys) => typeof body === 'object' && body !== null && !Array.isArray(body) && Object.keys(body).every((key) => keys.includes(key));
/** Text without control characters and double spaces, of the allowed length, or undefined. */
function text(value, min, max) {
  if (typeof value !== 'string' || value.length > 1000) return undefined;
  const clean = value.replace(/[\p{Cc}\p{Cf}\s]+/gu, ' ').trim();
  return [...clean].length >= min && [...clean].length <= max ? clean : undefined;
}
const email = (value) => {
  const clean = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return clean.length <= 254 && EMAIL.test(clean) ? clean : undefined;
};
/** All values, or undefined when one of them is missing. */
const complete = (values) => (Object.values(values).includes(undefined) ? undefined : values);
/** Seeing results includes seeing the students they belong to. */
function permissions(value) {
  if (!Array.isArray(value) || !value.every((id) => PERMISSION_IDS.includes(id))) return undefined;
  return PERMISSION_IDS.filter((id) => value.includes(id) || (id === 'students.view' && value.includes('results.view')));
}

/** The version of a consent notice. Whether it is the current one is decided in consent.js. */
const termsVersion = (value) => (typeof value === 'string' && /^[A-Za-z0-9._-]{1,40}$/.test(value) ? value : undefined);
export const parseConsent = (body) => (only(body, 'version') ? complete({ version: termsVersion(body.version) }) : undefined);

const STUDY = ['collegeId', 'unlistedCollegeName', 'course', 'department', 'yearOfStudy', 'graduationYear', 'rollNumber'];
const NO_STUDY = Object.fromEntries(STUDY.map((key) => [key, null]));

/** `notStudying: true` stands for all study details. Without it they are needed, so that nobody leaves them out by accident. */
export function parseProfile(body) {
  const isStudying = body?.notStudying === undefined;
  if (!only(body, 'name', 'phoneNumber', 'acceptedVersion', ...(isStudying ? STUDY : ['notStudying']))) return undefined;
  const { acceptedVersion = null } = body;
  const study = isStudying ? parseStudy(body) : body.notStudying === true ? NO_STUDY : undefined;
  return study && complete({
    name: text(body.name, 2, 100),
    phoneNumber: parsePhone(body.phoneNumber),
    ...study,
    acceptedVersion: acceptedVersion === null ? null : termsVersion(acceptedVersion),
  });
}

function parseStudy(body) {
  const { collegeId = null, unlistedCollegeName = null, rollNumber = null, yearOfStudy, graduationYear } = body;
  // Exactly one of the two: a registered college, or the name of another one.
  if ((collegeId === null) === (unlistedCollegeName === null)) return undefined;
  return complete({
    collegeId: collegeId === null || (typeof collegeId === 'string' && UUID.test(collegeId)) ? collegeId : undefined,
    unlistedCollegeName: unlistedCollegeName === null ? null : text(unlistedCollegeName, 2, 200),
    course: text(body.course, 2, 100),
    department: text(body.department, 2, 100),
    yearOfStudy: Number.isInteger(yearOfStudy) && yearOfStudy >= 1 && yearOfStudy <= 6 ? yearOfStudy : undefined,
    graduationYear: Number.isInteger(graduationYear) && graduationYear >= 2000 && graduationYear <= 2100 ? graduationYear : undefined,
    rollNumber: rollNumber === null ? null : text(rollNumber, 1, 50),
  });
}

export const parseCollege = (body) => (only(body, 'name', 'city') ? complete({ name: text(body.name, 2, 200), city: text(body.city, 2, 100) }) : undefined);

export const parseStatus = (body) => (only(body, 'status') && ['active', 'suspended'].includes(body.status) ? { status: body.status } : undefined);

const uuid = (value) => (typeof value === 'string' && UUID.test(value) ? value : undefined);
/** The place of a staff member: the college, and what the person may do there. */
const place = (body) => ({ collegeId: uuid(body.collegeId), permissions: permissions(body.permissions) });

/** For a Super Admin, or for a staff member with a college. A mix of the two is refused. */
export function parseInvitation(body) {
  const isAdmin = body?.role === 'super_admin';
  if (!only(body, 'name', 'email', ...(isAdmin ? ['role'] : ['collegeId', 'permissions']))) return undefined;
  const grant = isAdmin ? { role: 'super_admin', collegeId: null, permissions: [] } : { role: 'staff', ...place(body) };
  return complete({ name: text(body.name, 2, 100), email: email(body.email), ...grant });
}

/** Either the status of anyone, or the whole place of a staff member. */
export const parsePerson = (body) => parseStatus(body) ?? (only(body, 'collegeId', 'permissions') ? complete(place(body)) : undefined);

export const parseDecision = (body) => (only(body, 'decision') && ['approve', 'reject'].includes(body.decision) ? { decision: body.decision } : undefined);

export const parseCooldown = (body) => (only(body, 'days') && Number.isInteger(body.days) && body.days >= 0 && body.days <= MAX_COOLDOWN_DAYS ? { days: body.days } : undefined);
export const parseReason = (body) => (only(body, 'reason') ? complete({ reason: text(body.reason, MIN_REASON_LENGTH, MAX_REASON_LENGTH) }) : undefined);

const TOKEN = /^[A-Za-z0-9_-]{43}$/;
export const parseToken = (body) => (only(body, 'token') && TOKEN.test(body.token) ? { token: body.token } : undefined);
export const parseAccept = (body) => (only(body, 'token', 'password') && TOKEN.test(body.token) && typeof body.password === 'string' && body.password.length >= 8 && body.password.length <= 128 ? body : undefined);
