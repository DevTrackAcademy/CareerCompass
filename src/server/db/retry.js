/** Tells a database, or Neon Auth, that is briefly unreachable from a real fault, and tries once more. SERVER ONLY. */
const NETWORK = /^(ECONNRESET|ECONNREFUSED|ETIMEDOUT|EPIPE|ENOTFOUND|EAI_AGAIN|ENETUNREACH|EHOSTUNREACH|UND_ERR_\w+|NETWORK_\w+)$/;
// PostgreSQL: connection lost, shutting down or starting, too many connections, compute suspended, deadlock.
const POSTGRES = /^(08\w{3}|57P0[123]|53\w{3}|40001|40P01)$/;
const MESSAGE = /connection (terminated|error|lost)|terminating connection|not queryable|client has encountered|websocket|timeout exceeded when trying to connect/i;

export function isTemporary(error) {
  let e = error;
  for (let depth = 0; e && depth < 8; depth++) {
    const code = String(e.code ?? '');
    if (NETWORK.test(code) || POSTGRES.test(code) || MESSAGE.test(String(e.message ?? '')) || e.constructor?.name === 'ErrorEvent') return true;
    e = e.cause ?? e.error ?? e.errors?.[0];
  }
  return false;
}

/** Only for work that is safe to repeat: the first try may have been saved before its reply was lost. */
export async function withRetry(run) {
  try {
    return await run();
  } catch (error) {
    if (!isTemporary(error)) throw error;
    return run();
  }
}
