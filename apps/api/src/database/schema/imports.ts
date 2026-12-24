import {
  IMPORT_FAILURES,
  IMPORT_FORMATS,
  IMPORT_OPERATIONS,
  IMPORT_POLICIES,
  IMPORT_ROW_STATUSES,
  IMPORT_SKIP_REASONS,
  IMPORT_STATUSES,
  type ImportColumn,
} from '@marketplace/contracts';
import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { businesses } from './businesses.js';
import { createdAt, id, instant, oneOf, updatedAt } from './columns.js';
import { users } from './identity.js';
import { listings } from './listings.js';
import { mediaAssets } from './media.js';
import { organizations } from './organizations.js';

const organizationId = () =>
  uuid()
    .notNull()
    .references(() => organizations.id);

export const importJobs = pgTable(
  'import_jobs',
  {
    id: id(),
    organizationId: organizationId(),
    businessId: uuid().notNull(),
    /** El archivo se borra después de leerlo, y su registro a las 24 horas. */
    mediaId: uuid()
      .unique('import_jobs_media_unique')
      .references(() => mediaAssets.id, { onDelete: 'set null' }),
    fileName: text().notNull(),
    format: text({ enum: IMPORT_FORMATS }),
    status: text({ enum: IMPORT_STATUSES }).notNull().default('UPLOADED'),
    failureCode: text({ enum: IMPORT_FAILURES }),
    fileSha256: text(),
    /** Título que tenía en el archivo cada columna reconocida. */
    columnMapping: jsonb().$type<Partial<Record<ImportColumn, string>>>().notNull().default({}),
    ignoredColumns: jsonb().$type<string[]>().notNull().default([]),
    totalRows: integer().notNull().default(0),
    validRows: integer().notNull().default(0),
    invalidRows: integer().notNull().default(0),
    importedRows: integer().notNull().default(0),
    /** Solo afecta a las publicaciones nuevas. */
    publishOnImport: boolean().notNull().default(false),
    unidentifiedPolicy: text({ enum: IMPORT_POLICIES }).notNull().default('SKIP_DUPLICATES'),
    /** Quién confirmó: la importación se ejecuta con sus permisos. */
    confirmedBy: uuid().references(() => users.id),
    confirmedAt: instant(),
    finishedAt: instant(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    createdBy: uuid().references(() => users.id),
    updatedBy: uuid().references(() => users.id),
  },
  (t) => [
    unique('import_jobs_organization_id_unique').on(t.organizationId, t.id),
    foreignKey({
      name: 'import_jobs_business_fk',
      columns: [t.organizationId, t.businessId],
      foreignColumns: [businesses.organizationId, businesses.id],
    }),
    index('import_jobs_organization_idx').on(t.organizationId, t.id),
    index('import_jobs_business_file_idx').on(t.businessId, t.fileSha256),
    index('import_jobs_open_idx')
      .on(t.updatedAt)
      .where(sql`${t.status} in ('UPLOADED', 'VALIDATING', 'READY', 'IMPORTING')`),
    uniqueIndex('import_jobs_running_unique')
      .on(t.businessId)
      .where(sql`${t.status} = 'IMPORTING'`),
    check('import_jobs_format_check', oneOf(t.format, IMPORT_FORMATS)),
    check('import_jobs_status_check', oneOf(t.status, IMPORT_STATUSES)),
    check('import_jobs_policy_check', oneOf(t.unidentifiedPolicy, IMPORT_POLICIES)),
    check(
      'import_jobs_confirmed_check',
      sql`${t.status} not in ('IMPORTING', 'COMPLETED', 'COMPLETED_WITH_ERRORS') or (${t.confirmedBy} is not null and ${t.confirmedAt} is not null)`,
    ),
    check('import_jobs_failure_check', oneOf(t.failureCode, IMPORT_FAILURES)),
    check(
      'import_jobs_failed_check',
      sql`(${t.status} = 'FAILED') = (${t.failureCode} is not null)`,
    ),
    check('import_jobs_sha_check', sql`${t.fileSha256} ~ '^[0-9a-f]{64}$'`),
    check('import_jobs_rows_check', sql`${t.validRows} + ${t.invalidRows} <= ${t.totalRows}`),
  ],
);

export const importJobRows = pgTable(
  'import_job_rows',
  {
    id: id(),
    organizationId: organizationId(),
    importJobId: uuid().notNull(),
    /** El de la hoja de cálculo. */
    rowNumber: integer().notNull(),
    /** Solo las columnas reconocidas. */
    rawData: jsonb().$type<Partial<Record<ImportColumn, string>>>().notNull(),
    /** Datos listos para guardar. Un nulo no fue informado. */
    normalizedData: jsonb(),
    externalRef: text(),
    contentFingerprint: text(),
    status: text({ enum: IMPORT_ROW_STATUSES }).notNull().default('PENDING'),
    operation: text({ enum: IMPORT_OPERATIONS }),
    skipReason: text({ enum: IMPORT_SKIP_REASONS }),
    listingId: uuid(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique('import_job_rows_number_unique').on(t.importJobId, t.rowNumber),
    unique('import_job_rows_organization_id_unique').on(t.organizationId, t.id),
    foreignKey({
      name: 'import_job_rows_job_fk',
      columns: [t.organizationId, t.importJobId],
      foreignColumns: [importJobs.organizationId, importJobs.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'import_job_rows_listing_fk',
      columns: [t.organizationId, t.listingId],
      foreignColumns: [listings.organizationId, listings.id],
    }),
    check('import_job_rows_status_check', oneOf(t.status, IMPORT_ROW_STATUSES)),
    check('import_job_rows_operation_check', oneOf(t.operation, IMPORT_OPERATIONS)),
    check('import_job_rows_skip_check', oneOf(t.skipReason, IMPORT_SKIP_REASONS)),
    check(
      'import_job_rows_update_check',
      sql`${t.operation} <> 'UPDATE' or (${t.externalRef} is not null and ${t.listingId} is not null)`,
    ),
  ],
);

/** Sin fila cuando se refiere al archivo completo. */
export const importErrors = pgTable(
  'import_errors',
  {
    id: id(),
    organizationId: organizationId(),
    importJobId: uuid().notNull(),
    importJobRowId: uuid(),
    columnName: text().$type<ImportColumn>(),
    code: text().notNull(),
    message: text().notNull(),
    receivedValue: text(),
    createdAt: createdAt(),
  },
  (t) => [
    index('import_errors_job_idx').on(t.importJobId),
    index('import_errors_row_idx').on(t.importJobRowId),
    foreignKey({
      name: 'import_errors_job_fk',
      columns: [t.organizationId, t.importJobId],
      foreignColumns: [importJobs.organizationId, importJobs.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'import_errors_row_fk',
      columns: [t.organizationId, t.importJobRowId],
      foreignColumns: [importJobRows.organizationId, importJobRows.id],
    }).onDelete('cascade'),
  ],
);
