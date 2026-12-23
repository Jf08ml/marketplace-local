import {
  AVAILABILITIES,
  LISTING_STATUSES,
  LISTING_TYPES,
  PRICE_TYPES,
  PRICING_MODELS,
  PRODUCT_UNITS,
} from '@marketplace/contracts';
import { sql } from 'drizzle-orm';
import {
  char,
  check,
  foreignKey,
  index,
  numeric,
  pgTable,
  primaryKey,
  smallint,
  text,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { businesses } from './businesses.js';
import { categories } from './catalog.js';
import { createdAt, id, instant, oneOf, updatedAt } from './columns.js';
import { users } from './identity.js';
import { mediaAssets } from './media.js';
import { organizations } from './organizations.js';
import { serviceTypes } from './services.js';

const organizationId = () =>
  uuid()
    .notNull()
    .references(() => organizations.id);
const amount = () => numeric({ precision: 14, scale: 2, mode: 'number' });

/**
 * Lo que un negocio ofrece. El producto común (`product_id`) y las columnas de importación llegan
 * con las funciones que las usan.
 */
export const listings = pgTable(
  'listings',
  {
    id: id(),
    organizationId: organizationId(),
    businessId: uuid().notNull(),
    listingType: text({ enum: LISTING_TYPES }).notNull(),
    categoryId: uuid()
      .notNull()
      .references(() => categories.id),
    externalRef: text(),
    title: text().notNull(),
    slug: text().notNull().unique(),
    description: text(),
    brand: text(),
    modelReference: text(),
    status: text({ enum: LISTING_STATUSES }).notNull().default('DRAFT'),
    statusReason: text(),
    publishedAt: instant(),
    lastConfirmedAt: instant().notNull().defaultNow(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    createdBy: uuid().references(() => users.id),
    updatedBy: uuid().references(() => users.id),
  },
  (t) => [
    unique('listings_organization_id_unique').on(t.organizationId, t.id),
    foreignKey({
      name: 'listings_business_fk',
      columns: [t.organizationId, t.businessId],
      foreignColumns: [businesses.organizationId, businesses.id],
    }),
    uniqueIndex('listings_external_ref_unique')
      .on(t.businessId, sql`upper(btrim(${t.externalRef}))`)
      .where(sql`${t.externalRef} is not null`),
    index('listings_organization_status_idx').on(t.organizationId, t.status, t.id),
    index('listings_business_status_idx').on(t.businessId, t.status),
    index('listings_category_published_idx')
      .on(t.categoryId)
      .where(sql`${t.status} = 'PUBLISHED'`),
    check('listings_type_check', oneOf(t.listingType, LISTING_TYPES)),
    check('listings_status_check', oneOf(t.status, LISTING_STATUSES)),
    check('listings_title_check', sql`char_length(${t.title}) between 5 and 140`),
    check('listings_slug_check', sql`${t.slug} ~ '^[a-z0-9]+(-[a-z0-9]+)*$'`),
    check('listings_description_check', sql`char_length(${t.description}) <= 5000`),
    check('listings_external_ref_check', sql`char_length(${t.externalRef}) between 1 and 60`),
    check('listings_brand_check', sql`char_length(${t.brand}) <= 80`),
    check('listings_model_check', sql`char_length(${t.modelReference}) <= 80`),
  ],
);

/** La posición 0 es la portada. */
export const listingImages = pgTable(
  'listing_images',
  {
    organizationId: organizationId(),
    listingId: uuid().notNull(),
    mediaId: uuid().notNull().unique('listing_images_media_unique'),
    position: smallint().notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.listingId, t.position] }),
    foreignKey({
      name: 'listing_images_listing_fk',
      columns: [t.organizationId, t.listingId],
      foreignColumns: [listings.organizationId, listings.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'listing_images_media_fk',
      columns: [t.organizationId, t.mediaId],
      foreignColumns: [mediaAssets.organizationId, mediaAssets.id],
    }),
    check('listing_images_position_check', sql`${t.position} between 0 and 7`),
  ],
);

/** Precio y disponibilidad generales del negocio. `branch_id` está reservada: siempre nula. */
export const productOffers = pgTable(
  'product_offers',
  {
    id: id(),
    organizationId: organizationId(),
    listingId: uuid().notNull(),
    branchId: uuid(),
    priceType: text({ enum: PRICE_TYPES }).notNull(),
    priceAmount: amount(),
    currency: char({ length: 3 }).notNull().default('COP'),
    unit: text({ enum: PRODUCT_UNITS }).notNull(),
    availability: text({ enum: AVAILABILITIES }).notNull(),
    availabilityConfirmedAt: instant(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    createdBy: uuid().references(() => users.id),
    updatedBy: uuid().references(() => users.id),
  },
  (t) => [
    unique('product_offers_listing_branch_unique').on(t.listingId, t.branchId).nullsNotDistinct(),
    foreignKey({
      name: 'product_offers_listing_fk',
      columns: [t.organizationId, t.listingId],
      foreignColumns: [listings.organizationId, listings.id],
    }),
    index('product_offers_price_idx').on(t.priceAmount),
    check('product_offers_branch_check', sql`${t.branchId} is null`),
    check('product_offers_price_type_check', oneOf(t.priceType, PRICE_TYPES)),
    check(
      'product_offers_price_check',
      sql`(${t.priceType} = 'ON_REQUEST') = (${t.priceAmount} is null) and ${t.priceAmount} > 0`,
    ),
    check('product_offers_currency_check', sql`${t.currency} = 'COP'`),
    check('product_offers_unit_check', oneOf(t.unit, PRODUCT_UNITS)),
    check('product_offers_availability_check', oneOf(t.availability, AVAILABILITIES)),
  ],
);

export const serviceOffers = pgTable(
  'service_offers',
  {
    listingId: uuid().primaryKey(),
    organizationId: organizationId(),
    serviceTypeId: uuid()
      .notNull()
      .references(() => serviceTypes.id),
    pricingModel: text({ enum: PRICING_MODELS }).notNull(),
    priceAmount: amount(),
    visitFeeAmount: amount(),
    currency: char({ length: 3 }).notNull().default('COP'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    createdBy: uuid().references(() => users.id),
    updatedBy: uuid().references(() => users.id),
  },
  (t) => [
    foreignKey({
      name: 'service_offers_listing_fk',
      columns: [t.organizationId, t.listingId],
      foreignColumns: [listings.organizationId, listings.id],
    }),
    index('service_offers_type_idx').on(t.serviceTypeId),
    check('service_offers_pricing_check', oneOf(t.pricingModel, PRICING_MODELS)),
    check(
      'service_offers_price_check',
      sql`(${t.pricingModel} = 'QUOTE') = (${t.priceAmount} is null) and ${t.priceAmount} > 0`,
    ),
    check('service_offers_visit_check', sql`${t.visitFeeAmount} >= 0`),
    check('service_offers_currency_check', sql`${t.currency} = 'COP'`),
  ],
);
