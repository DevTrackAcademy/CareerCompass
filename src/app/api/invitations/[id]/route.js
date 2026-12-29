/** DELETE: withdraw an open invitation. */
import { route } from '../../../../server/api.js';
import { getDb } from '../../../../server/db/client.js';
import { revokeInvitation } from '../../../../server/people/invitations.js';

export const DELETE = route(async ({ actor, id }) => ({ body: await revokeInvitation(getDb(), { actor, invitationId: id }) }), { roles: ['super_admin'], write: true });
