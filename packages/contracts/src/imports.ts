import { z } from 'zod';
import {
  IMPORT_FORMATS,
  IMPORT_OPERATIONS,
  IMPORT_POLICIES,
  IMPORT_ROW_STATUSES,
  IMPORT_SKIP_REASONS,
  IMPORT_STATUSES,
} from './statuses.js';

export const MAX_IMPORT_ROWS = 2_000;
export const MAX_IMPORT_COLUMNS = 30;

/** Columnas de la plantilla, en su orden. Solo productos. */
export const IMPORT_COLUMNS = [
  'codigo',
  'nombre',
  'descripcion',
  'categoria',
  'marca',
  'referencia',
  'tipo_precio',
  'precio',
  'unidad',
  'disponibilidad',
] as const;

export const IMPORT_FAILURES = [
  'UNREADABLE',
  'OLD_EXCEL',
  'TOO_LARGE',
  'TOO_MANY_ROWS',
  'TOO_MANY_COLUMNS',
  'MISSING_COLUMNS',
  'REPEATED_COLUMNS',
  'EMPTY',
  'NO_VALID_ROWS',
  'FILE_MISSING',
  'PROCESSING_FAILED',
  'PERMISSION_LOST',
  'BUSINESS_ARCHIVED',
] as const;

export const createImportSchema = z.object({ businessId: z.uuid(), mediaId: z.uuid() });

/** Publicar solo afecta a los productos nuevos. */
export const confirmImportSchema = z.object({
  publish: z.boolean(),
  duplicates: z.enum(IMPORT_POLICIES),
});

/** Lo que ocurriría u ocurrió al importar, o las que tienen errores. */
export const IMPORT_ROW_GROUPS = ['CREATE', 'UPDATE', 'SKIP', 'INVALID'] as const;
export const listImportRowsSchema = z.object({
  group: z.enum(IMPORT_ROW_GROUPS).optional(),
  /** Número de la última fila recibida. */
  cursor: z.coerce.number().int().min(1).optional(),
});

export const importSummarySchema = z.object({
  id: z.uuid(),
  businessId: z.uuid(),
  fileName: z.string(),
  format: z.enum(IMPORT_FORMATS).nullable(),
  status: z.enum(IMPORT_STATUSES),
  totalRows: z.int(),
  validRows: z.int(),
  invalidRows: z.int(),
  /** Creadas o actualizadas hasta ahora. */
  importedRows: z.int(),
  createdAt: z.iso.datetime(),
});
export const importListSchema = z.object({ items: z.array(importSummarySchema) });

export const importSchema = importSummarySchema.extend({
  failureCode: z.enum(IMPORT_FAILURES).nullable(),
  /** Columna de la plantilla y título que tenía en el archivo. */
  columns: z.array(z.object({ column: z.enum(IMPORT_COLUMNS), header: z.string() })),
  /** Títulos que no se reconocieron: no se importan ni se guardan sus datos. */
  ignoredColumns: z.array(z.string()),
  /** Válidas que no se pudieron guardar al importar. */
  failedRows: z.int(),
  /** Filas según lo que pasaría o pasó con ellas. */
  toCreate: z.int(),
  toUpdate: z.int(),
  toSkip: z.int(),
  /** De las omitidas, las que se crearían con `CREATE_ALL`. */
  possibleDuplicates: z.int(),
  /** Creadas que se pidió publicar y quedaron como borrador. */
  notPublished: z.int(),
  /** Avisos o errores de todo el archivo. */
  notices: z.array(z.string()),
  /** Este negocio ya importó un archivo idéntico. */
  repeatedFile: z.boolean(),
});

export const importRowSchema = z.object({
  /** El de la hoja de cálculo. */
  rowNumber: z.int(),
  status: z.enum(IMPORT_ROW_STATUSES),
  operation: z.enum(IMPORT_OPERATIONS).nullable(),
  skipReason: z.enum(IMPORT_SKIP_REASONS).nullable(),
  /** Publicación existente que se actualizaría. */
  listingId: z.uuid().nullable(),
  /** Texto de cada celda, tal como venía. */
  values: z.partialRecord(z.enum(IMPORT_COLUMNS), z.string()),
  errors: z.array(
    z.object({
      column: z.enum(IMPORT_COLUMNS).nullable(),
      message: z.string(),
      receivedValue: z.string().nullable(),
    }),
  ),
});
export const importRowListSchema = z.object({
  items: z.array(importRowSchema),
  nextCursor: z.int().nullable(),
});

export type ImportFormat = (typeof IMPORT_FORMATS)[number];
export type ImportOperation = (typeof IMPORT_OPERATIONS)[number];
export type ImportSkipReason = (typeof IMPORT_SKIP_REASONS)[number];
export type ImportStatus = (typeof IMPORT_STATUSES)[number];
export type ImportColumn = (typeof IMPORT_COLUMNS)[number];
export type ImportFailure = (typeof IMPORT_FAILURES)[number];
export type ImportRowGroup = (typeof IMPORT_ROW_GROUPS)[number];
export type CreateImportInput = z.infer<typeof createImportSchema>;
export type ConfirmImportInput = z.infer<typeof confirmImportSchema>;
export type ListImportRowsInput = z.infer<typeof listImportRowsSchema>;
export type ImportSummary = z.infer<typeof importSummarySchema>;
export type ImportList = z.infer<typeof importListSchema>;
export type ImportJob = z.infer<typeof importSchema>;
export type ImportRow = z.infer<typeof importRowSchema>;
export type ImportRowList = z.infer<typeof importRowListSchema>;
