/** POST: register a college. */
import { route } from '../../../server/api.js';
import { getDb } from '../../../server/db/client.js';
import { createCollege } from '../../../server/people/people.js';
import { parseCollege } from '../../../server/people/requests.js';

export const POST = route(async ({ actor, input }) => ({ status: 201, body: await createCollege(getDb(), { actor, input }) }), { roles: ['super_admin'], write: true, parse: parseCollege });
