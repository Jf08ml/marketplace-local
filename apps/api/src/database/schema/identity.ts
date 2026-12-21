import { USER_STATUSES } from '@marketplace/contracts';
import { sql } from 'drizzle-orm';
import { check, pgTable, text, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { createdAt, id, instant, oneOf, updatedAt } from './columns.js';

export const users = pgTable(
  'users',
  {
    id: id(),
    email: text().notNull(),
    emailVerifiedAt: instant(),
    status: text({ enum: USER_STATUSES }).notNull().default('PENDING_VERIFICATION'),
    lastLoginAt: instant(),
    deletedAt: instant(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('users_email_unique').on(sql`lower(${t.email})`),
    check('users_status_check', oneOf(t.status, USER_STATUSES)),
  ],
);

export const userProfiles = pgTable(
  'user_profiles',
  {
    userId: uuid()
      .primaryKey()
      .references(() => users.id),
    fullName: text().notNull(),
    phone: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    check('user_profiles_full_name_check', sql`char_length(${t.fullName}) between 2 and 120`),
    check('user_profiles_phone_check', sql`${t.phone} ~ '^\\+[1-9][0-9]{7,14}$'`),
  ],
);

export const platformAdmins = pgTable('platform_admins', {
  userId: uuid()
    .primaryKey()
    .references(() => users.id),
  grantedBy: uuid().references(() => users.id),
  revokedAt: instant(),
  createdAt: createdAt(),
});
