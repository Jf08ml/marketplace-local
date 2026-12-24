// Solo tipos: así el navegador no carga Zod.
import type {
  ImportFailure,
  ImportRow,
  ImportRowGroup,
  ImportSkipReason,
  ImportStatus,
} from '@marketplace/contracts';

export const IMPORT_STATUS_LABELS: Record<ImportStatus, string> = {
  UPLOADED: 'En espera',
  VALIDATING: 'Revisando',
  READY: 'Vista previa lista',
  IMPORTING: 'Importando',
  COMPLETED: 'Terminada',
  COMPLETED_WITH_ERRORS: 'Terminada con errores',
  FAILED: 'No se completó',
  CANCELLED: 'Descartada',
};

export const FAILURE_MESSAGES: Record<ImportFailure, string> = {
  UNREADABLE: 'No pudimos leer el archivo. Ábrelo en Excel y guárdalo de nuevo como .xlsx o .csv.',
  OLD_EXCEL: 'Es un Excel antiguo (.xls) o tiene contraseña. Guárdalo como .xlsx, sin contraseña.',
  TOO_LARGE: 'El archivo tiene demasiado contenido. Divídelo en varios de máximo 5 MB.',
  TOO_MANY_ROWS: 'Tiene más de 2.000 filas. Divídelo en varios archivos.',
  TOO_MANY_COLUMNS: 'Tiene más de 30 columnas. Borra las que no necesitas.',
  MISSING_COLUMNS:
    'No encontramos la columna «nombre» ni la columna «codigo». Usa los títulos de la plantilla.',
  REPEATED_COLUMNS: 'Hay más de una columna para el mismo dato. Deja una sola.',
  EMPTY: 'El archivo no tiene productos.',
  NO_VALID_ROWS: 'Todas las filas tienen errores. Corrígelas y sube el archivo de nuevo.',
  FILE_MISSING: 'El archivo no terminó de subir. Súbelo de nuevo.',
  PROCESSING_FAILED: 'Tuvimos un problema y no pudimos terminar. Sube el archivo de nuevo.',
  PERMISSION_LOST: 'Quien confirmó la importación ya no tiene permiso para importar.',
  BUSINESS_ARCHIVED: 'El negocio está archivado.',
};

export const SKIP_MESSAGES: Record<ImportSkipReason, string> = {
  POSSIBLE_DUPLICATE:
    'Parece repetido: hay otro producto con el mismo nombre, marca, referencia y unidad.',
  ARCHIVED_LISTING: 'Ese código es de una publicación archivada, que ya no se puede actualizar.',
};

/** Valor en la dirección de la página. */
export const GROUPS: { id: ImportRowGroup; slug: string; label: string; done: string }[] = [
  { id: 'CREATE', slug: 'nuevas', label: 'Nuevas', done: 'Creadas' },
  { id: 'UPDATE', slug: 'actualizan', label: 'Actualizan', done: 'Actualizadas' },
  { id: 'SKIP', slug: 'omitidas', label: 'Se omiten', done: 'Omitidas' },
  { id: 'INVALID', slug: 'errores', label: 'Con errores', done: 'Con errores' },
];

export const countProducts = (count: number) =>
  count === 1 ? '1 producto' : `${count.toLocaleString('es-CO')} productos`;

/** `stopped`: la importación terminó sin llegar a las filas que siguen pendientes. */
export function describeRow(
  row: Pick<ImportRow, 'status' | 'operation' | 'skipReason'>,
  stopped: boolean,
) {
  if (row.status === 'INVALID') return { label: 'Con errores', tone: 'warning' } as const;
  if (row.status === 'FAILED') return { label: 'No se importó', tone: 'warning' } as const;
  if (row.status === 'SKIPPED') return { label: 'Omitida', tone: 'neutral' } as const;
  if (row.status === 'IMPORTED') {
    return row.operation === 'UPDATE'
      ? ({ label: 'Actualizada', tone: 'accent' } as const)
      : ({ label: 'Creada', tone: 'brand' } as const);
  }
  if (stopped) return { label: 'Sin importar', tone: 'neutral' } as const;
  if (row.skipReason) return { label: 'Se omite', tone: 'neutral' } as const;
  return row.operation === 'UPDATE'
    ? ({ label: 'Actualiza', tone: 'accent' } as const)
    : ({ label: 'Nueva', tone: 'brand' } as const);
}
