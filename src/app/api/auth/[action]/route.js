/** POST: one login action, such as "sign-in". See src/server/auth-actions.js for the list. */
import { route } from '../../../../server/api.js';
import { isAction, parseAction, runAction } from '../../../../server/auth-actions.js';

export async function POST(request, context) {
  const { action } = await context.params;
  if (!isAction(action)) return new Response(null, { status: 404 });
  return route(({ input }) => runAction(action, { request, input }), { open: true, write: true, once: true, parse: (body) => parseAction(action, body) })(request);
}
