import {
  MEDIA_PURPOSES,
  MEDIA_STATUSES,
  MEDIA_VISIBILITIES,
  type ImageSize,
} from '@marketplace/contracts';
import { sql } from 'drizzle-orm';
import { check, index, integer, jsonb, pgTable, text, unique, uuid } from 'drizzle-orm/pg-core';
import { createdAt, id, oneOf, updatedAt } from './columns.js';
import { users } from './identity.js';
import { organizations } from './organizations.js';

/** El archivo está en el almacenamiento S3; aquí solo su registro. */
export const mediaAssets = pgTable(
  'media_assets',
  {
    id: id(),
    /** Nula si pertenece a un consumidor. */
    organizationId: uuid().references(() => organizations.id),
    ownerUserId: uuid()
      .notNull()
      .references(() => users.id),
    purpose: text({ enum: MEDIA_PURPOSES }).notNull(),
    status: text({ enum: MEDIA_STATUSES }).notNull().default('PENDING_UPLOAD'),
    /** Original en el espacio privado. Generada: nunca contiene el nombre del archivo. */
    storageKey: text().notNull().unique('media_assets_storage_key_unique'),
    originalFilename: text().notNull(),
    /** Datos del contenido real, no los que declaró el navegador. */
    mimeType: text(),
    sizeBytes: integer(),
    width: integer(),
    height: integer(),
    variants: jsonb().$type<Record<ImageSize, string>>(),
    visibility: text({ enum: MEDIA_VISIBILITIES }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    // Destino de las claves compuestas, igual que en `businesses`.
    unique('media_assets_organization_id_unique').on(t.organizationId, t.id),
    index('media_assets_updated_idx').on(t.updatedAt),
    check('media_assets_purpose_check', oneOf(t.purpose, MEDIA_PURPOSES)),
    check('media_assets_status_check', oneOf(t.status, MEDIA_STATUSES)),
    check('media_assets_visibility_check', oneOf(t.visibility, MEDIA_VISIBILITIES)),
    check('media_assets_filename_check', sql`char_length(${t.originalFilename}) between 1 and 255`),
    check(
      'media_assets_ready_check',
      sql`${t.status} <> 'READY' or (${t.mimeType} is not null and ${t.sizeBytes} is not null)`,
    ),
  ],
);
