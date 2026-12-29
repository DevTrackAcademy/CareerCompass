/** DELETE: take back an exception that is neither used nor expired. */
import { route } from '../../../../server/api.js';
import { getDb } from '../../../../server/db/client.js';
import { revokeException } from '../../../../server/people/people.js';

export const DELETE = route(async ({ actor, id }) => ({ body: await revokeException(getDb(), { actor, exceptionId: id }) }), { roles: ['super_admin'], write: true });
