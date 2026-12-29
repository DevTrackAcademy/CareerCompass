/** PATCH: suspend or reinstate someone, or change a staff member's college and permissions. DELETE: remove a staff member or Super Admin. */
import { route } from '../../../../server/api.js';
import { getDb } from '../../../../server/db/client.js';
import { changePerson, removePerson } from '../../../../server/people/people.js';
import { parsePerson } from '../../../../server/people/requests.js';

export const PATCH = route(async ({ actor, id, input }) => ({ body: await changePerson(getDb(), { actor, userId: id, input }) }), { roles: ['super_admin'], write: true, parse: parsePerson });

export const DELETE = route(async ({ actor, id }) => ({ body: await removePerson(getDb(), { actor, userId: id }) }), { roles: ['super_admin'], write: true });
