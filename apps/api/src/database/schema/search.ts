import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  customType,
  index,
  pgTable,
  real,
  text,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { createdAt, id, instant } from './columns.js';
import { users } from './identity.js';
import { listings } from './listings.js';
import { organizations } from './organizations.js';

const tsvector = customType<{ data: string }>({ dataType: () => 'tsvector' });

/**
 * Texto preparado de cada publicación; lo escribe el worker. No copia negocio, categoría, precio ni
 * estado: la búsqueda los lee de las vistas públicas, así un índice atrasado nunca muestra algo
 * retirado ni filtra por un precio viejo (CA-01).
 */
export const listingSearchDocuments = pgTable(
  'listing_search_documents',
  {
    listingId: uuid()
      .primaryKey()
      .references(() => listings.id, { onDelete: 'cascade' }),
    organizationId: uuid()
      .notNull()
      .references(() => organizations.id),
    /** Como suena, para comparar con errores de escritura. */
    normalizedText: text().notNull(),
    searchVector: tsvector().notNull(),
    qualityScore: real().notNull(),
    indexedAt: instant().notNull().defaultNow(),
  },
  (t) => [
    index('listing_search_documents_vector_idx').using('gin', t.searchVector),
    index('listing_search_documents_text_idx').using('gin', t.normalizedText.op('gin_trgm_ops')),
  ],
);

/** Se aplican al buscar, no al indexar: cambiarlos surte efecto de inmediato. */
export const searchSynonyms = pgTable(
  'search_synonyms',
  {
    id: id(),
    term: text().notNull(),
    expansion: text().notNull(),
    /** Si es falso, buscar `expansion` no encuentra `term`. */
    twoWay: boolean().notNull().default(true),
    createdAt: createdAt(),
    createdBy: uuid().references(() => users.id),
  },
  (t) => [
    uniqueIndex('search_synonyms_unique').on(sql`lower(${t.term})`, sql`lower(${t.expansion})`),
    check('search_synonyms_term_check', sql`char_length(${t.term}) between 2 and 60`),
    check('search_synonyms_expansion_check', sql`char_length(${t.expansion}) between 2 and 60`),
  ],
);
