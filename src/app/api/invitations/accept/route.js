/** POST: take the role from an invitation. Needs the secret link and the account's password. */
import { route } from '../../../../server/api.js';
import { getDb } from '../../../../server/db/client.js';
import { acceptInvitation } from '../../../../server/people/invitations.js';
import { parseAccept } from '../../../../server/people/requests.js';

export const POST = route(async ({ input, request }) => {
  const { cookies, ...body } = await acceptInvitation(getDb(), { request, input });
  return { body, cookies };
}, { open: true, write: true, once: true, parse: parseAccept });
