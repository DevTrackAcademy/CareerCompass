/** POST: let one student start one survey before the waiting time is over. */
import { route } from '../../../../../server/api.js';
import { getDb } from '../../../../../server/db/client.js';
import { grantException } from '../../../../../server/people/people.js';
import { parseReason } from '../../../../../server/people/requests.js';

export const POST = route(async ({ actor, id, input }) => ({ status: 201, body: await grantException(getDb(), { actor, userId: id, input }) }), { roles: ['super_admin'], write: true, parse: parseReason });
