/** PATCH: approve or decline a student. Staff can do this only in their own college. */
import { route } from '../../../../server/api.js';
import { getDb } from '../../../../server/db/client.js';
import { decideMembership } from '../../../../server/people/people.js';
import { parseDecision } from '../../../../server/people/requests.js';

export const PATCH = route(async ({ actor, id, input }) => ({ body: await decideMembership(getDb(), { actor, userId: id, input }) }), { roles: ['super_admin', 'staff'], permission: 'students.approve', write: true, parse: parseDecision });
