import type { ImportColumn } from '@marketplace/contracts';

interface ReportedError {
  rowNumber: number;
  values: Partial<Record<ImportColumn, string>>;
  column: ImportColumn | null;
  receivedValue: string | null;
  message: string;
}

/**
 * Celda de CSV. Lo que Excel ejecutaría como fórmula se antepone con un apóstrofo: el valor viene
 * de un archivo ajeno (RS-02).
 */
function cell(value: string | number | null | undefined): string {
  const text = String(value ?? '');
  const safe = /^\s*[=+\-@]/.test(text) ? `'${text}` : text;
  return /[";\n\r]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

/** Con `;` y marca UTF-8, igual que la plantilla. */
export function errorReport(errors: ReportedError[]): Buffer {
  const lines = [
    ['fila', 'codigo', 'nombre', 'columna', 'valor', 'motivo'],
    ...errors.map(({ rowNumber, values, column, receivedValue, message }) => [
      rowNumber,
      values.codigo,
      values.nombre,
      column,
      receivedValue,
      message,
    ]),
  ];
  return Buffer.from(`\ufeff${lines.map((line) => line.map(cell).join(';')).join('\r\n')}\r\n`);
}
