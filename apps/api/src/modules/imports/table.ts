import { MAX_IMPORT_COLUMNS, MAX_IMPORT_ROWS, type ImportFailure } from '@marketplace/contracts';

/** Texto total de las celdas: una hoja pequeña puede repetir miles de veces un texto enorme. */
const MAX_TEXT = 8_000_000;
/** Filas anteriores al encabezado, como el nombre del negocio. */
const EXTRA_ROWS = 10;

/** El archivo completo no se puede importar. El detalle se muestra al comercio. */
export class ImportFileError extends Error {
  constructor(
    readonly code: ImportFailure,
    readonly detail?: string,
  ) {
    super(code);
  }
}

export interface Cell {
  text: string;
  /** Excel la guardó como número: pudo perder ceros a la izquierda. */
  numeric?: boolean;
  /** `#N/A`, `#¡VALOR!` y similares. */
  error?: boolean;
}
export interface SheetRow {
  /** El de la hoja de cálculo. */
  number: number;
  /** Con huecos donde no hay celda. */
  cells: (Cell | undefined)[];
}

/** Sin caracteres de control, que PostgreSQL no admite o no se ven. */
const clean = (text: string) =>
  text
    .toWellFormed()
    .replace(/\r\n?/g, '\n')
    .replace(/[^\P{Cc}\n\t]|\u200b|\ufeff/gu, '')
    .replace(/\u00a0/g, ' ')
    .trim();

/** Recorta sin dejar medio emoji, que PostgreSQL rechaza. */
export const cut = (text: string, max: number) => text.slice(0, max).toWellFormed();

/** Reúne las filas con contenido y corta la lectura en cuanto se supera un límite. */
export class TableBuilder {
  readonly rows: SheetRow[] = [];
  private text = 0;

  add(number: number, cells: (Cell | undefined)[]): void {
    const kept: SheetRow['cells'] = [];
    // `forEach` salta los huecos.
    cells.forEach((cell, index) => {
      const text = cell && clean(cell.text);
      if (!text) return;
      if (index >= MAX_IMPORT_COLUMNS) throw new ImportFileError('TOO_MANY_COLUMNS');
      this.text += text.length;
      kept[index] = { ...cell, text };
    });
    if (!kept.length) return;
    if (this.text > MAX_TEXT) throw new ImportFileError('TOO_LARGE');
    if (this.rows.length > MAX_IMPORT_ROWS + EXTRA_ROWS) throw new ImportFileError('TOO_MANY_ROWS');
    this.rows.push({ number, cells: kept });
  }
}
