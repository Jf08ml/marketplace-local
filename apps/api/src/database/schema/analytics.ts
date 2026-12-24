import { CONTACT_CHANNELS, SEARCH_TERM_CLASSES, VIEW_SOURCES } from '@marketplace/contracts';
import { sql } from 'drizzle-orm';
import {
  check,
  foreignKey,
  index,
  jsonb,
  pgTable,
  smallint,
  text,
  unique,
  uuid,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';
import { branches, businesses } from './businesses.js';
import { createdAt, id, instant, oneOf } from './columns.js';
import { users } from './identity.js';
import { listings } from './listings.js';
import { organizations } from './organizations.js';
import { cities, neighborhoods } from './territory.js';

const isVisitor = (column: AnyPgColumn) => sql`${column} ~ '^[0-9a-f]{32}$'`;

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
    check('contact_events_visitor_check', isVisitor(t.visitorHash)),
  ],
);

/** Una al día por visitante, porque `visitor_hash` cambia cada día. */
export const listingViews = pgTable(
  'listing_views',
  {
    id: id(),
    organizationId: uuid()
      .notNull()
      .references(() => organizations.id),
    businessId: uuid().notNull(),
    listingId: uuid().notNull(),
    visitorHash: text().notNull(),
    source: text({ enum: VIEW_SOURCES }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    foreignKey({
      name: 'listing_views_business_fk',
      columns: [t.organizationId, t.businessId],
      foreignColumns: [businesses.organizationId, businesses.id],
    }),
    foreignKey({
      name: 'listing_views_listing_fk',
      columns: [t.organizationId, t.listingId],
      foreignColumns: [listings.organizationId, listings.id],
    }),
    unique('listing_views_visitor_unique').on(t.listingId, t.visitorHash),
    index('listing_views_business_idx').on(t.businessId, t.createdAt),
    check('listing_views_visitor_check', isVisitor(t.visitorHash)),
    check('listing_views_source_check', oneOf(t.source, VIEW_SOURCES)),
  ],
);

/** Visitas a la página del negocio, con la misma regla. */
export const businessProfileViews = pgTable(
  'business_profile_views',
  {
    id: id(),
    organizationId: uuid()
      .notNull()
      .references(() => organizations.id),
    businessId: uuid().notNull(),
    visitorHash: text().notNull(),
    source: text({ enum: VIEW_SOURCES }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    foreignKey({
      name: 'business_profile_views_business_fk',
      columns: [t.organizationId, t.businessId],
      foreignColumns: [businesses.organizationId, businesses.id],
    }),
    unique('business_profile_views_visitor_unique').on(t.businessId, t.visitorHash),
    check('business_profile_views_visitor_check', isVisitor(t.visitorHash)),
    check('business_profile_views_source_check', oneOf(t.source, VIEW_SOURCES)),
  ],
);

/**
 * Búsquedas. El texto llega sin correos ni teléfonos; si se quitó alguno, `normalized_query` queda
 * vacío, porque lo que resta no es lo que la persona buscaba.
 */
export const searchEvents = pgTable(
  'search_events',
  {
    id: id(),
    visitorHash: text().notNull(),
    queryText: text(),
    normalizedQuery: text(),
    /** Categoría, tipo, precio y disponibilidad, si se usaron. */
    filters: jsonb().notNull(),
    cityId: uuid()
      .notNull()
      .references(() => cities.id),
    neighborhoodId: uuid().references(() => neighborhoods.id),
    /** Los de la primera página: no es el total. */
    resultsCount: smallint().notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    index('search_events_created_idx').on(t.createdAt),
    index('search_events_empty_idx')
      .on(t.normalizedQuery, t.createdAt)
      .where(sql`${t.resultsCount} = 0`),
    check('search_events_visitor_check', isVisitor(t.visitorHash)),
    check('search_events_query_check', sql`char_length(${t.queryText}) <= 100`),
    check('search_events_filters_check', sql`jsonb_typeof(${t.filters}) = 'object'`),
    check('search_events_results_check', sql`${t.resultsCount} >= 0`),
  ],
);

/** Por qué un término no encontró nada. Se conserva aunque se borre el detalle. */
export const searchTermReviews = pgTable(
  'search_term_reviews',
  {
    normalizedQuery: text().primaryKey(),
    classification: text({ enum: SEARCH_TERM_CLASSES }).notNull(),
    notes: text(),
    reviewedBy: uuid()
      .notNull()
      .references(() => users.id),
    reviewedAt: instant().notNull().defaultNow(),
  },
  (t) => [
    check('search_term_reviews_class_check', oneOf(t.classification, SEARCH_TERM_CLASSES)),
    check('search_term_reviews_notes_check', sql`char_length(${t.notes}) between 1 and 300`),
  ],
);
