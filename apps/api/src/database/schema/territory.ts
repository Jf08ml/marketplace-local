import { sql } from 'drizzle-orm';
import {
  boolean,
  char,
  check,
  customType,
  index,
  pgTable,
  text,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { createdAt, id, updatedAt } from './columns.js';

/** Punto WGS84. Se escribe y se lee con funciones de PostGIS, no como valor de JavaScript. */
export const geographyPoint = customType<{ data: string }>({
  dataType: () => 'geography(Point,4326)',
});

export const countries = pgTable('countries', {
  id: id(),
  code: char({ length: 2 }).notNull().unique(),
  name: text().notNull(),
  createdAt: createdAt(),
});

export const departments = pgTable(
  'departments',
  {
    id: id(),
    countryId: uuid()
      .notNull()
      .references(() => countries.id),
    code: text().notNull(),
    name: text().notNull(),
    createdAt: createdAt(),
  },
  (t) => [unique('departments_country_code_unique').on(t.countryId, t.code)],
);

/** Todos los municipios, para la dirección de notificaciones. `is_active`: el marketplace opera allí. */
export const cities = pgTable(
  'cities',
  {
    id: id(),
    departmentId: uuid()
      .notNull()
      .references(() => departments.id),
    code: text().notNull(),
    name: text().notNull(),
    slug: text().notNull().unique(),
    center: geographyPoint().notNull(),
    isActive: boolean().notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique('cities_department_code_unique').on(t.departmentId, t.code),
    check('cities_slug_check', sql`${t.slug} ~ '^[a-z0-9]+(-[a-z0-9]+)*$'`),
  ],
);

export const neighborhoods = pgTable(
  'neighborhoods',
  {
    id: id(),
    cityId: uuid()
      .notNull()
      .references(() => cities.id),
    name: text().notNull(),
    slug: text().notNull(),
    zone: text(),
    center: geographyPoint(),
    source: text().notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique('neighborhoods_city_slug_unique').on(t.cityId, t.slug),
    // Permite que una ubicación exija que el barrio pertenezca a su ciudad.
    unique('neighborhoods_city_id_unique').on(t.cityId, t.id),
    index('neighborhoods_center_idx').using('gist', t.center),
    check('neighborhoods_slug_check', sql`${t.slug} ~ '^[a-z0-9]+(-[a-z0-9]+)*$'`),
  ],
);
