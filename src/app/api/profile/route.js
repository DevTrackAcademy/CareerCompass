/** PUT: the student's own profile. The first save turns a new account into a student account. */
import { route } from '../../../server/api.js';
import { changeName } from '../../../server/auth-actions.js';
import { getDb } from '../../../server/db/client.js';
import { saveProfile } from '../../../server/people/people.js';
import { parseProfile } from '../../../server/people/requests.js';

export const PUT = route(async ({ actor, input, request }) => {
  const body = await saveProfile(getDb(), { actor, input });
  // Neon Auth keeps the name.
  const cookies = input.name === actor.name ? [] : await changeName(request, input.name);
  return { body, cookies };
}, { incomplete: true, write: true, parse: parseProfile });
