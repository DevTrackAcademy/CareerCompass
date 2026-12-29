/** POST: the student accepts the consent notice that their page showed. */
import { route } from '../../../server/api.js';
import { getDb } from '../../../server/db/client.js';
import { saveConsent } from '../../../server/people/consent.js';
import { parseConsent } from '../../../server/people/requests.js';

export const POST = route(async ({ userId, input }) => ({ body: await saveConsent(getDb(), { userId, ...input }) }), { write: true, parse: parseConsent });
