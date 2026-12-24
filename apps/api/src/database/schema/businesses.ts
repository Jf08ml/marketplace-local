import {
  BRANCH_STATUSES,
  BUSINESS_STATUSES,
  LOCATION_VISIBILITIES,
  type OpeningHours,
} from '@marketplace/contracts';
import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  foreignKey,
  index,
  jsonb,
  pgTable,
  primaryKey,
  text,
  unique,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';
import { categories } from './catalog.js';
import { createdAt, id, instant, oneOf, updatedAt } from './columns.js';
import { users } from './identity.js';
import { mediaAssets } from './media.js';
import { organizations } from './organizations.js';
import { cities, geographyPoint, neighborhoods } from './territory.js';

const isPhone = (column: AnyPgColumn) => sql`${column} ~ '^\\+[1-9][0-9]{7,14}$'`;
const organizationId = () =>
  uuid()
    .notNull()
    .references(() => organizations.id);

export const businesses = pgTable(
  'businesses',
  {
    id: id(),
    organizationId: organizationId(),
    name: text().notNull(),
    slug: text().notNull().unique(),
    description: text(),
    logoMediaId: uuid(),
    whatsappPhone: text(),
    publicPhone: text(),
    status: text({ enum: BUSINESS_STATUSES }).notNull().default('DRAFT'),
    /** Por qué lo suspendió la plataforma. El negocio lo ve. */
    statusReason: text(),
    verifiedAt: instant(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    createdBy: uuid().references(() => users.id),
    updatedBy: uuid().references(() => users.id),
  },
  (t) => [
    // Destino de las claves compuestas: impiden relacionar datos de dos organizaciones.
    unique('businesses_organization_id_unique').on(t.organizationId, t.id),
    foreignKey({
      name: 'businesses_logo_fk',
      columns: [t.organizationId, t.logoMediaId],
      foreignColumns: [mediaAssets.organizationId, mediaAssets.id],
    }),
    index('businesses_logo_idx').on(t.logoMediaId),
    index('businesses_organization_status_idx').on(t.organizationId, t.status),
    index('businesses_active_idx')
      .on(t.id)
      .where(sql`${t.status} = 'ACTIVE'`),
    check('businesses_name_check', sql`char_length(${t.name}) between 2 and 120`),
    check('businesses_slug_check', sql`${t.slug} ~ '^[a-z0-9]+(-[a-z0-9]+)*$'`),
    check('businesses_description_check', sql`char_length(${t.description}) <= 2000`),
    check('businesses_whatsapp_check', isPhone(t.whatsappPhone)),
    check('businesses_phone_check', isPhone(t.publicPhone)),
    check('businesses_status_check', oneOf(t.status, BUSINESS_STATUSES)),
  ],
);

export const businessCategories = pgTable(
  'business_categories',
  {
    organizationId: organizationId(),
    businessId: uuid().notNull(),
    categoryId: uuid()
      .notNull()
      .references(() => categories.id),
    isPrimary: boolean().notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.businessId, t.categoryId] }),
    foreignKey({
      name: 'business_categories_business_fk',
      columns: [t.organizationId, t.businessId],
      foreignColumns: [businesses.organizationId, businesses.id],
    }),
    uniqueIndex('business_categories_primary_unique')
      .on(t.businessId)
      .where(sql`${t.isPrimary}`),
    index('business_categories_category_idx').on(t.categoryId),
  ],
);

/** Unidad que atiende. El lugar físico está en `business_locations`. */
export const branches = pgTable(
  'branches',
  {
    id: id(),
    organizationId: organizationId(),
    businessId: uuid().notNull(),
    name: text().notNull(),
    phone: text(),
    whatsappPhone: text(),
    openingHours: jsonb().$type<OpeningHours>(),
    isPrimary: boolean().notNull().default(false),
    status: text({ enum: BRANCH_STATUSES }).notNull().default('ACTIVE'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    createdBy: uuid().references(() => users.id),
    updatedBy: uuid().references(() => users.id),
  },
  (t) => [
    unique('branches_business_name_unique').on(t.businessId, t.name),
    unique('branches_organization_business_id_unique').on(t.organizationId, t.businessId, t.id),
    foreignKey({
      name: 'branches_business_fk',
      columns: [t.organizationId, t.businessId],
      foreignColumns: [businesses.organizationId, businesses.id],
    }),
    uniqueIndex('branches_primary_unique')
      .on(t.businessId)
      .where(sql`${t.isPrimary}`),
    check('branches_name_check', sql`char_length(${t.name}) between 2 and 120`),
    check('branches_phone_check', isPhone(t.phone)),
    check('branches_whatsapp_check', isPhone(t.whatsappPhone)),
    check('branches_hours_check', sql`jsonb_typeof(${t.openingHours}) = 'object'`),
    check('branches_status_check', oneOf(t.status, BRANCH_STATUSES)),
  ],
);

/** Sin sucursal es la base privada de quien no atiende en un local. Oculta si no se indica. */
export const businessLocations = pgTable(
  'business_locations',
  {
    id: id(),
    organizationId: organizationId(),
    businessId: uuid().notNull(),
    branchId: uuid(),
    cityId: uuid()
      .notNull()
      .references(() => cities.id),
    neighborhoodId: uuid(),
    address: text(),
    addressNotes: text(),
    position: geographyPoint(),
    visibility: text({ enum: LOCATION_VISIBILITIES }).notNull().default('HIDDEN'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique('business_locations_branch_unique').on(t.branchId),
    uniqueIndex('business_locations_base_unique')
      .on(t.businessId)
      .where(sql`${t.branchId} is null`),
    foreignKey({
      name: 'business_locations_business_fk',
      columns: [t.organizationId, t.businessId],
      foreignColumns: [businesses.organizationId, businesses.id],
    }),
    foreignKey({
      name: 'business_locations_branch_fk',
      columns: [t.organizationId, t.businessId, t.branchId],
      foreignColumns: [branches.organizationId, branches.businessId, branches.id],
    }),
    // El barrio debe ser de la ciudad.
    foreignKey({
      name: 'business_locations_neighborhood_fk',
      columns: [t.cityId, t.neighborhoodId],
      foreignColumns: [neighborhoods.cityId, neighborhoods.id],
    }),
    index('business_locations_position_idx').using('gist', t.position),
    check('business_locations_visibility_check', oneOf(t.visibility, LOCATION_VISIBILITIES)),
    check(
      'business_locations_public_check',
      sql`${t.visibility} <> 'PUBLIC'
        or (${t.branchId} is not null and ${t.address} is not null and ${t.position} is not null)`,
    ),
    check(
      'business_locations_approximate_check',
      sql`${t.visibility} <> 'APPROXIMATE' or ${t.neighborhoodId} is not null`,
    ),
  ],
);
