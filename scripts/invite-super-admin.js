/**
 * Creates an invitation for the first Super Admin and prints its link once. After that, Super Admins invite each other on
 * /admin. This is also the way back in if none of them can log in any more.
 *
 *   node scripts/invite-super-admin.js <email> <full name>
 *
 * The link goes to the site in APP_URL and the invitation into the database in DATABASE_URL. Send the link only to that
 * person. It works for 72 hours, and only together with their confirmed email and password.
 */
import { existsSync } from 'node:fs';
import { connect } from '../src/server/db/client.js';
import { createInvitation, VALID_HOURS } from '../src/server/people/invitations.js';
import { parseInvitation } from '../src/server/people/requests.js';

const [email, ...words] = process.argv.slice(2);
const input = parseInvitation({ email, name: words.join(' '), role: 'super_admin' });
if (!input) {
  console.error('Usage: node scripts/invite-super-admin.js <email> <full name>');
  process.exit(1);
}
if (existsSync('.env.local')) process.loadEnvFile('.env.local');

const { db, close } = connect();
try {
  const { link } = await createInvitation(db, { actor: null, input });
  console.log(`Invitation for ${input.email}, valid for ${VALID_HOURS} hours. This link is shown only once:\n${link}`);
} catch (error) {
  // Only messages written for people. Anything else could quote the database address.
  console.error(error.code === 'CONFLICT' ? error.message : `The invitation was not created (${error.cause?.code ?? error.code ?? error.constructor.name}).`);
  process.exitCode = 1;
} finally {
  await close();
}
