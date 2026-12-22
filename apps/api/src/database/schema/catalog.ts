import { CATEGORY_VERTICALS, LISTING_TYPES } from '@marketplace/contracts';
import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  foreignKey,
  integer,
  pgTable,
  text,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { createdAt, id, oneOf, updatedAt } from './columns.js';

/** Categorías (sin padre) y subcategorías. Un trigger impide un tercer nivel. */
export const categories = pgTable(
  'categories',
  {
    id: id(),
    parentId: uuid(),
    name: text().notNull(),
    slug: text().notNull().unique(),
    vertical: text({ enum: CATEGORY_VERTICALS }).notNull(),
    allowedListingTypes: text({ enum: LISTING_TYPES }).array().notNull(),
    isActive: boolean().notNull().default(false),
    sortOrder: integer().notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    foreignKey({ columns: [t.parentId], foreignColumns: [t.id] }),
    unique('categories_parent_name_unique').on(t.parentId, t.name).nullsNotDistinct(),
    check('categories_vertical_check', oneOf(t.vertical, CATEGORY_VERTICALS)),
    check(
      'categories_listing_types_check',
      sql`${t.allowedListingTypes} <@ array['PRODUCT', 'SERVICE'] and cardinality(${t.allowedListingTypes}) > 0`,
    ),
    check('categories_slug_check', sql`${t.slug} ~ '^[a-z0-9]+(-[a-z0-9]+)*$'`),
  ],
);
