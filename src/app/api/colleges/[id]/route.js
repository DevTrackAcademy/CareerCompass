/** PATCH: suspend or reinstate a college. */
import { route } from '../../../../server/api.js';
import { getDb } from '../../../../server/db/client.js';
import { setCollegeStatus } from '../../../../server/people/people.js';
import { parseStatus } from '../../../../server/people/requests.js';

export const PATCH = route(async ({ actor, id, input }) => ({ body: await setCollegeStatus(getDb(), { actor, collegeId: id, input }) }), { roles: ['super_admin'], write: true, parse: parseStatus });
