/**
 * Neon Auth's own tables, in the schema `neon_auth`. READ ONLY: Neon creates, changes and fills them. We read them and
 * refer to `user.id`. drizzle.config.js leaves this file out, so no migration can touch them. Only the columns that we
 * read are listed, and never a password or code. `session.token` is only compared, never returned (access.js).
 */
import { boolean, pgSchema, text, timestamp, uuid } from 'drizzle-orm/pg-core';

const neonAuth = pgSchema('neon_auth');
const time = (name) => timestamp(name, { withTimezone: true });

export const neonUser = neonAuth.table('user', {
  id: uuid('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull(),
  emailVerified: boolean('emailVerified').notNull(),
});

export const neonSession = neonAuth.table('session', {
  id: uuid('id').primaryKey(),
  userId: uuid('userId').notNull(),
  token: text('token').notNull(),
  expiresAt: time('expiresAt').notNull(),
  createdAt: time('createdAt').notNull(),
  // Set when a Neon administrator opened this session as someone else.
  impersonatedBy: text('impersonatedBy'),
});

/** One row per login method: `credential` is email and password, otherwise `google` or `github`. */
export const neonAccount = neonAuth.table('account', {
  id: uuid('id').primaryKey(),
  userId: uuid('userId').notNull(),
  providerId: text('providerId').notNull(),
});
