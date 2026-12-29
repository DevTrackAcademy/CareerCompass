/**
 * Database connection. SERVER ONLY: never import this from browser code.
 *
 * Uses Neon's WebSocket pool because saving an answer needs an interactive transaction, which Neon's HTTP driver
 * does not support. The connection opens on first use, so a build does not need DATABASE_URL.
 */
import { Pool } from '@neondatabase/serverless';
import { drizzle } from 'drizzle-orm/neon-serverless';
import * as schema from './schema/index.js';

/** For scripts, which must close their pool when they finish. */
export function connect(connectionString = process.env.DATABASE_URL) {
  if (!connectionString) throw new Error('DATABASE_URL is not set. See .env.example.');
  const pool = new Pool({ connectionString });
  // Without these listeners, a dropped connection would stop the whole process: the first covers idle connections, the
  // second those in use. The query in progress still fails, and its transaction is undone. Log no details: they may
  // name the host.
  const lost = () => console.error('A database connection was lost.');
  pool.on('error', lost);
  pool.on('connect', (client) => client.on('error', lost));
  return { db: drizzle(pool, { schema }), close: () => pool.end() };
}

/** The application's shared connection. Kept on globalThis so that reloads during development reuse it. */
export function getDb() {
  globalThis.__devtrackDb ??= connect();
  return globalThis.__devtrackDb.db;
}
