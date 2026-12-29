/**
 * Drizzle Kit. `npm run db:generate` writes migrations and needs no database.
 * `npm run db:migrate` applies them, using Neon's direct (unpooled) connection.
 */
import { existsSync } from 'node:fs';
import { defineConfig } from 'drizzle-kit';

if (existsSync('.env.local')) process.loadEnvFile('.env.local');

export default defineConfig({
  dialect: 'postgresql',
  // Without neon-auth.js, whose tables belong to Neon.
  schema: ['./src/server/db/schema/people.js', './src/server/db/schema/assessment.js'],
  // The folder `drizzle` holds the migrations of the first design. They were never run on this database.
  out: './migrations',
  strict: true,
  dbCredentials: { url: process.env.DATABASE_URL_UNPOOLED ?? '' },
});
