import { COVERAGE_AREA_TYPES } from '@marketplace/contracts';
import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  foreignKey,
  index,
  integer,
  pgTable,
  primaryKey,
  smallint,
  text,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { businesses } from './businesses.js';
import { categories } from './catalog.js';
import { createdAt, id, oneOf, updatedAt } from './columns.js';
import { users } from './identity.js';
import { organizations } from './organizations.js';
import { cities, geographyPoint, neighborhoods } from './territory.js';

const organizationId = () =>
  uuid()
    .notNull()
    .references(() => organizations.id);

/** Trabajos concretos dentro de una categoría: «Destape de cañerías» en Plomería. */
export const serviceTypes = pgTable(
  'service_types',
  {
    id: id(),
    categoryId: uuid()
      .notNull()
      .references(() => categories.id),
    name: text().notNull(),
    slug: text().notNull().unique(),
    isActive: boolean().notNull().default(false),
    sortOrder: integer().notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('service_types_category_idx').on(t.categoryId),
    check('service_types_slug_check', sql`${t.slug} ~ '^[a-z0-9]+(-[a-z0-9]+)*$'`),
  ],
);

export const serviceProfiles = pgTable(
  'service_profiles',
  {
    id: id(),
    organizationId: organizationId(),
    businessId: uuid().notNull().unique('service_profiles_business_unique'),
    headline: text(),
    bio: text(),
    yearsExperience: smallint(),
    acceptsRequests: boolean().notNull(),
    providesWarranty: boolean(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    createdBy: uuid().references(() => users.id),
    updatedBy: uuid().references(() => users.id),
  },
  (t) => [
    unique('service_profiles_organization_id_unique').on(t.organizationId, t.id),
    foreignKey({
      name: 'service_profiles_business_fk',
      columns: [t.organizationId, t.businessId],
      foreignColumns: [businesses.organizationId, businesses.id],
    }),
    check('service_profiles_headline_check', sql`char_length(${t.headline}) between 5 and 120`),
    check('service_profiles_bio_check', sql`char_length(${t.bio}) <= 2000`),
    check('service_profiles_years_check', sql`${t.yearsExperience} between 0 and 80`),
  ],
);

export const serviceProfileTypes = pgTable(
  'service_profile_types',
  {
    organizationId: organizationId(),
    serviceProfileId: uuid().notNull(),
    serviceTypeId: uuid()
      .notNull()
      .references(() => serviceTypes.id),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.serviceProfileId, t.serviceTypeId] }),
    foreignKey({
      name: 'service_profile_types_profile_fk',
      columns: [t.organizationId, t.serviceProfileId],
      foreignColumns: [serviceProfiles.organizationId, serviceProfiles.id],
    }).onDelete('cascade'),
    index('service_profile_types_type_idx').on(t.serviceTypeId),
  ],
);

/** El centro de un radio puede ser la casa del técnico: ninguna vista pública lo entrega. */
export const serviceCoverageAreas = pgTable(
  'service_coverage_areas',
  {
    id: id(),
    organizationId: organizationId(),
    businessId: uuid().notNull(),
    areaType: text({ enum: COVERAGE_AREA_TYPES }).notNull(),
    cityId: uuid()
      .notNull()
      .references(() => cities.id),
    neighborhoodId: uuid(),
    center: geographyPoint(),
    radiusM: integer(),
    createdAt: createdAt(),
  },
  (t) => [
    unique('service_coverage_areas_unique')
      .on(t.businessId, t.areaType, t.cityId, t.neighborhoodId)
      .nullsNotDistinct(),
    foreignKey({
      name: 'service_coverage_areas_business_fk',
      columns: [t.organizationId, t.businessId],
      foreignColumns: [businesses.organizationId, businesses.id],
    }),
    foreignKey({
      name: 'service_coverage_areas_neighborhood_fk',
      columns: [t.cityId, t.neighborhoodId],
      foreignColumns: [neighborhoods.cityId, neighborhoods.id],
    }),
    index('service_coverage_areas_center_idx').using('gist', t.center),
    index('service_coverage_areas_place_idx').on(t.cityId, t.neighborhoodId),
    check('service_coverage_areas_type_check', oneOf(t.areaType, COVERAGE_AREA_TYPES)),
    check(
      'service_coverage_areas_fields_check',
      sql`(${t.areaType} = 'NEIGHBORHOOD') = (${t.neighborhoodId} is not null)
        and (${t.areaType} = 'RADIUS') = (${t.center} is not null)
        and (${t.areaType} = 'RADIUS') = (${t.radiusM} is not null)`,
    ),
    check('service_coverage_areas_radius_check', sql`${t.radiusM} between 500 and 50000`),
  ],
);
