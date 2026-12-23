import {
  VERIFICATION_CHECKS,
  VERIFICATION_METHODS,
  VERIFICATION_STATUSES,
} from '@marketplace/contracts';
import { sql } from 'drizzle-orm';
import {
  check,
  foreignKey,
  index,
  jsonb,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { businesses } from './businesses.js';
import { createdAt, id, instant, oneOf, updatedAt } from './columns.js';
import { users } from './identity.js';
import { organizations } from './organizations.js';

/** Qué se comprobó de un negocio. No guarda copias ni números de documentos. */
export const businessVerifications = pgTable(
  'business_verifications',
  {
    id: id(),
    organizationId: uuid()
      .notNull()
      .references(() => organizations.id),
    businessId: uuid().notNull(),
    status: text({ enum: VERIFICATION_STATUSES }).notNull().default('SUBMITTED'),
    submittedBy: uuid()
      .notNull()
      .references(() => users.id),
    submittedAt: instant().notNull().defaultNow(),
    reviewedBy: uuid().references(() => users.id),
    reviewedAt: instant(),
    method: text({ enum: VERIFICATION_METHODS }),
    checklist: jsonb().$type<(typeof VERIFICATION_CHECKS)[number][]>().notNull().default([]),
    messageToBusiness: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    foreignKey({
      name: 'business_verifications_business_fk',
      columns: [t.organizationId, t.businessId],
      foreignColumns: [businesses.organizationId, businesses.id],
    }),
    uniqueIndex('business_verifications_open_unique')
      .on(t.businessId)
      .where(sql`${t.status} in ('SUBMITTED', 'IN_REVIEW', 'NEEDS_INFO')`),
    index('business_verifications_business_idx').on(t.businessId),
    check('business_verifications_status_check', oneOf(t.status, VERIFICATION_STATUSES)),
    check('business_verifications_method_check', oneOf(t.method, VERIFICATION_METHODS)),
    check(
      'business_verifications_message_check',
      sql`${t.status} not in ('NEEDS_INFO', 'REJECTED') or ${t.messageToBusiness} is not null`,
    ),
  ],
);
