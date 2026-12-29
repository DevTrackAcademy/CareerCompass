/** PUT: how many days a student waits between two surveys. */
import { route } from '../../../server/api.js';
import { getDb } from '../../../server/db/client.js';
import { changeCooldown } from '../../../server/people/people.js';
import { parseCooldown } from '../../../server/people/requests.js';

export const PUT = route(async ({ actor, input }) => ({ body: await changeCooldown(getDb(), { actor, input }) }), { roles: ['super_admin'], write: true, parse: parseCooldown });
