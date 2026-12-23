import { LISTING_TYPES } from '@marketplace/contracts';
import { boolean, integer, pgSchema, text, uuid } from 'drizzle-orm/pg-core';

/**
 * Vistas del esquema `pub`, lo único que lee app_public. Se crean en migraciones escritas a mano:
 * este archivo queda fuera de `schema/` para que drizzle-kit no intente generarlas.
 */
const pub = pgSchema('pub');

export const publicCities = pub
  .view('cities', {
    id: uuid().notNull(),
    name: text().notNull(),
    slug: text().notNull(),
    department: text().notNull(),
    isActive: boolean().notNull(),
  })
  .existing();

export const publicNeighborhoods = pub
  .view('neighborhoods', {
    id: uuid().notNull(),
    cityId: uuid().notNull(),
    name: text().notNull(),
    slug: text().notNull(),
    zone: text(),
  })
  .existing();

export const publicCategories = pub
  .view('categories', {
    id: uuid().notNull(),
    parentId: uuid(),
    name: text().notNull(),
    slug: text().notNull(),
    allowedListingTypes: text({ enum: LISTING_TYPES }).array().notNull(),
    sortOrder: integer().notNull(),
  })
  .existing();

export const publicServiceTypes = pub
  .view('service_types', {
    id: uuid().notNull(),
    categoryId: uuid().notNull(),
    name: text().notNull(),
    slug: text().notNull(),
    sortOrder: integer().notNull(),
  })
  .existing();
