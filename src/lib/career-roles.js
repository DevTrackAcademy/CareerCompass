/**
 * Career roles that a student suggests in the feedback. The page and the server use the same rules.
 *
 * The list is only a help while typing. It has nothing to do with the engine's 16 directions or its questions, and no
 * survey result ever depends on it.
 */
export const MAX_ROLE_LENGTH = 25;
export const MAX_ROLES = 10;
const MAX_SUGGESTIONS = 5;

/** Each name keeps to MAX_ROLE_LENGTH, and none repeats one of the 16 directions. */
export const CAREER_ROLES = [
  // Software, data and security
  'Software Engineer', 'Web Developer', 'Android Developer', 'iOS Developer', 'Game Developer', 'Blockchain Developer', 'AR/VR Developer', 'Salesforce Developer',
  'Data Scientist', 'Data Analyst', 'Data Architect', 'Database Administrator', 'BI Analyst', 'AI Researcher', 'NLP Engineer', 'Computer Vision Engineer', 'MLOps Engineer', 'Prompt Engineer',
  'Site Reliability Engineer', 'Network Engineer', 'System Administrator', 'Solutions Architect', 'Support Engineer', 'IT Consultant', 'SAP Consultant',
  'Security Analyst', 'Ethical Hacker', 'Penetration Tester', 'Test Automation Engineer', 'Technical Writer', 'Developer Advocate', 'GIS Analyst', 'Quantum Researcher',
  // Hardware and other engineering
  'Robotics Engineer', 'Hardware Engineer', 'Firmware Engineer', 'VLSI Design Engineer', 'Telecom Engineer', 'Drone Engineer', 'Electrical Engineer', 'Electronics Engineer',
  'Mechanical Engineer', 'Mechatronics Engineer', 'Automobile Engineer', 'Aerospace Engineer', 'Civil Engineer', 'Structural Engineer', 'Chemical Engineer', 'Environmental Engineer',
  'Industrial Engineer', 'Production Engineer', 'Biomedical Engineer', 'Bioinformatics Scientist',
  // Design and media
  'Product Designer', 'Graphic Designer', 'Motion Designer', 'Game Designer', 'Industrial Designer', 'Interior Designer', 'Fashion Designer', 'UX Researcher', 'Architect',
  '3D Artist', 'Animator', 'Video Editor', 'Photographer', 'Content Writer', 'Content Creator', 'Journalist',
  // Business and finance
  'Business Analyst', 'Project Manager', 'Program Manager', 'Engineering Manager', 'Scrum Master', 'Operations Manager', 'Supply Chain Analyst', 'Management Consultant', 'Entrepreneur',
  'Digital Marketer', 'SEO Specialist', 'Marketing Manager', 'Sales Manager', 'Customer Success Manager', 'HR Manager', 'Recruiter',
  'Financial Analyst', 'Investment Banker', 'Chartered Accountant', 'Actuary', 'Bank Officer', 'Economist',
  // Science, teaching and public service
  'Research Scientist', 'Statistician', 'Mathematician', 'Professor', 'Teacher', 'Career Counsellor', 'Psychologist', 'Doctor', 'Pharmacist', 'Lawyer', 'Patent Analyst',
  'Civil Services Officer', 'Defence Officer', 'Police Officer', 'Pilot',
];

/** Equal for "UI/UX design" and "ui ux Design". C++ and C# stay different. */
const keyOf = (name) => name.toLowerCase().replace(/[^\p{L}\p{M}\p{N}+#]+/gu, ' ').trim();
export const isSameRole = (a, b) => keyOf(a) === keyOf(b);

/** Characters as a person counts them, and as PostgreSQL does. */
const lengthOf = (text) => [...text].length;

/** A career role as it is saved, on one line, or null if it is not one. It needs a letter, and no control character. */
export function cleanRole(value) {
  if (typeof value !== 'string') return null;
  const role = value.normalize('NFC').replace(/\s+/g, ' ').trim();
  return lengthOf(role) <= MAX_ROLE_LENGTH && /\p{L}/u.test(role) && !/\p{Cc}/u.test(role) ? role : null;
}

/**
 * What fits the text so far, best first: names that begin with it, then a later word that does, then the rest. The
 * engine's directions are among them, except what the student already chose.
 * @returns {{ name: string, isDirection: boolean }[]}
 */
export function suggestRoles(text, { roles, directionIds }, directions) {
  const wanted = keyOf(text);
  if (!wanted) return [];
  const rank = ({ name }) => [keyOf(name).startsWith(wanted), ` ${keyOf(name)}`.includes(` ${wanted}`), keyOf(name).includes(wanted)].indexOf(true);
  return [
    ...directions.filter(({ id }) => !directionIds.includes(id)).map(({ name }) => ({ name, isDirection: true })),
    ...CAREER_ROLES.filter((name) => !roles.some((role) => isSameRole(role, name))).map((name) => ({ name, isDirection: false })),
  ].filter((entry) => rank(entry) >= 0).sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name)).slice(0, MAX_SUGGESTIONS);
}

/**
 * Adds a role that the student typed or picked. One of the engine's directions is ticked instead, so nothing is there
 * twice. Returns the new choice with a `message`, or only the `problem`.
 */
export function addRole({ roles, directionIds }, text, directions) {
  // A direction with a longer name is cut off in the text field.
  const isCut = lengthOf(text) === MAX_ROLE_LENGTH;
  const direction = directions.find(({ name }) => isSameRole(name, text) || (isCut && keyOf(name).startsWith(keyOf(text))));
  if (direction) return { roles, directionIds: [...new Set([...directionIds, direction.id])], message: `${direction.name} is one of the directions above and is now selected.` };
  const role = cleanRole(CAREER_ROLES.find((name) => isSameRole(name, text)) ?? text);
  if (!role) return { problem: `Please enter a career role with up to ${MAX_ROLE_LENGTH} characters, for example Data Analyst.` };
  if (roles.some((other) => isSameRole(other, role))) return { problem: `${role} is already in your list.` };
  if (roles.length >= MAX_ROLES) return { problem: `You can suggest up to ${MAX_ROLES} career roles.` };
  return { roles: [...roles, role], directionIds, message: `${role} was added.` };
}
