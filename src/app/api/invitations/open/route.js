/** POST: what an invitation link is for. The secret is in the body, so it reaches no server log. */
import { route } from '../../../../server/api.js';
import { getDb } from '../../../../server/db/client.js';
import { readInvitation } from '../../../../server/people/invitations.js';
import { parseToken } from '../../../../server/people/requests.js';

export const POST = route(async ({ input }) => ({ body: await readInvitation(getDb(), input) }), { open: true, write: true, parse: parseToken });
