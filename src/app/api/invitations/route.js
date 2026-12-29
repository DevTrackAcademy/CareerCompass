/** POST: a Super Admin invites a staff member to a college, or another Super Admin. */
import { route } from '../../../server/api.js';
import { getDb } from '../../../server/db/client.js';
import { createInvitation } from '../../../server/people/invitations.js';
import { parseInvitation } from '../../../server/people/requests.js';

export const POST = route(async ({ actor, input }) => ({ status: 201, body: await createInvitation(getDb(), { actor, input }) }), { roles: ['super_admin'], write: true, parse: parseInvitation });
