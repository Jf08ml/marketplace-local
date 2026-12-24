import { MAX_IMPORT_BYTES, type ImportFormat } from '@marketplace/contracts';
import { readCsv } from './read-csv.js';
import { readXlsx } from './read-xlsx.js';
import { ImportFileError, type SheetRow } from './table.js';

const startsWith = (input: Buffer, ...bytes: number[]) =>
  input.subarray(0, bytes.length).equals(Buffer.from(bytes));

/** El formato sale del contenido, nunca del nombre ni del tipo que declaró el navegador. */
export function detectFormat(input: Buffer): ImportFormat {
  if (!input.length) throw new ImportFileError('EMPTY');
  if (input.length > MAX_IMPORT_BYTES) throw new ImportFileError('TOO_LARGE');
  if (startsWith(input, 0x50, 0x4b, 0x03, 0x04)) return 'XLSX';
  // Excel 97 (.xls) y los .xlsx con contraseña comparten este contenedor.
  if (startsWith(input, 0xd0, 0xcf, 0x11, 0xe0)) throw new ImportFileError('OLD_EXCEL');
  return 'CSV';
}

export async function readRows(
  input: Buffer,
  format: ImportFormat,
  signal?: AbortSignal,
): Promise<SheetRow[]> {
  const rows = format === 'XLSX' ? await readXlsx(input, signal) : await readCsv(input, signal);
  if (!rows.length) throw new ImportFileError('EMPTY');
  return rows;
}
