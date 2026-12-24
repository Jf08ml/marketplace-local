import type { CreateUploadInput } from '@marketplace/contracts';

type ImportType = Extract<CreateUploadInput, { purpose: 'IMPORT_FILE' }>['contentType'];

/** Lo admitido por la API (`contracts/media`). Se repite para no traer Zod al navegador. */
export const MAX_IMPORT_BYTES = 5 * 1024 * 1024;
const TYPES: Record<string, ImportType> = {
  csv: 'text/csv',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};

/** Por la extensión: Windows informa un CSV como Excel, o no informa nada. */
export const importType = (name: string): ImportType | undefined =>
  TYPES[name.split('.').at(-1)!.toLowerCase()];

/** Aviso inmediato; la comprobación que cuenta es la del servidor. */
export function importFileProblem(file: { name: string; size: number }): string | null {
  if (/\.xls$/i.test(file.name)) return 'Abre el archivo en Excel y guárdalo como .xlsx.';
  if (!importType(file.name)) return 'Elige un archivo .xlsx o .csv.';
  if (file.size === 0) return 'El archivo está vacío.';
  if (file.size > MAX_IMPORT_BYTES) return 'El archivo pesa más de 5 MB. Divídelo en varios.';
  return null;
}
