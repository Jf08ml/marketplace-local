import { CONTACT_CHANNELS } from '@marketplace/contracts';
import { sql } from 'drizzle-orm';
import { check, foreignKey, index, pgTable, text, uuid } from 'drizzle-orm/pg-core';
import { branches, businesses } from './businesses.js';
import { createdAt, id, oneOf } from './columns.js';
import { listings } from './listings.js';
import { organizations } from './organizations.js';

/**
 * Clics para contactar a un negocio. Se guardan todos; las repeticiones se descartan al calcular
 * métricas. Nunca se guarda usuario, IP ni navegador: `visitor_hash` cambia cada día.
 */
export const contactEvents = pgTable(
  'contact_events',
  {
    id: id(),
    organizationId: uuid()
      .notNull()
      .references(() => organizations.id),
    businessId: uuid().notNull(),
    branchId: uuid(),
    listingId: uuid(),
    channel: text({ enum: CONTACT_CHANNELS }).notNull(),
    visitorHash: text().notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    foreignKey({
      name: 'contact_events_business_fk',
      columns: [t.organizationId, t.businessId],
      foreignColumns: [businesses.organizationId, businesses.id],
    }),
    foreignKey({
      name: 'contact_events_branch_fk',
      columns: [t.organizationId, t.businessId, t.branchId],
      foreignColumns: [branches.organizationId, branches.businessId, branches.id],
    }),
    foreignKey({
      name: 'contact_events_listing_fk',
      columns: [t.organizationId, t.listingId],
      foreignColumns: [listings.organizationId, listings.id],
    }),
    index('contact_events_business_idx').on(t.businessId, t.createdAt),
    check('contact_events_channel_check', oneOf(t.channel, CONTACT_CHANNELS)),
    check('contact_events_visitor_check', sql`${t.visitorHash} ~ '^[0-9a-f]{32}$'`),
  ],
);
