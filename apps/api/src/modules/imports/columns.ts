import type { ImportColumn } from '@marketplace/contracts';
import { ImportFileError, type Cell, type SheetRow } from './table.js';

/** Los listados suelen traer antes un título o el nombre del negocio. */
const HEADER_SEARCH_ROWS = 10;
const HEADER_LENGTH = 100;

/**
 * Otros títulos frecuentes. Pocos y sin ambigüedad: «descripción» puede ser el nombre en un listado
 * y la descripción en otro, así que no se adivina.
 */
const ALIASES: Record<ImportColumn, string[]> = {
  codigo: ['cod', 'sku', 'codigo producto', 'codigo del producto', 'codigo interno'],
  nombre: ['producto', 'articulo', 'nombre producto', 'nombre del producto', 'titulo'],
  descripcion: ['detalle', 'caracteristicas'],
  categoria: [],
  marca: ['fabricante'],
  referencia: ['ref', 'modelo'],
  tipo_precio: ['tipo de precio'],
  precio: [
    'valor',
    'precio venta',
    'precio de venta',
    'precio unitario',
    'valor unitario',
    'precio publico',
  ],
  unidad: ['und', 'unidad de medida', 'unidad medida'],
  disponibilidad: [],
};
const COLUMNS = Object.keys(ALIASES) as ImportColumn[];

/** Sin tildes, mayúsculas ni símbolos. */
export const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

export interface Header {
  /** Posición en `rows`. */
  row: number;
  /** Posición de cada columna reconocida. */
  positions: Partial<Record<ImportColumn, number>>;
  titles: Partial<Record<ImportColumn, string>>;
  ignored: string[];
}

function positionsOf(cells: (Cell | undefined)[]) {
  const names = Array.from(cells, (cell) => plain(cell?.text ?? ''));
  const positions: Partial<Record<ImportColumn, number>> = {};
  const repeated: ImportColumn[] = [];
  for (const column of COLUMNS) {
    const find = (accepted: string[]) =>
      names.flatMap((name, index) => (accepted.includes(name) ? [index] : []));
    // El título de la plantilla gana sobre los parecidos.
    const exact = find([plain(column)]);
    const found = exact.length ? exact : find(ALIASES[column]);
    if (found.length > 1) repeated.push(column);
    if (found.length) positions[column] = found[0]!;
  }
  return { positions, repeated };
}

const usable = (positions: Header['positions']) =>
  positions.nombre !== undefined || positions.codigo !== undefined;

/** Cuántas columnas reconoce la mejor fila. Sirve para elegir el separador de un CSV. */
export const recognizedColumns = (rows: SheetRow[]) =>
  Math.max(
    0,
    ...rows
      .slice(0, HEADER_SEARCH_ROWS)
      .map(({ cells }) => Object.keys(positionsOf(cells).positions).length),
  );

export function findHeader(rows: SheetRow[]): Header {
  const candidates = rows.slice(0, HEADER_SEARCH_ROWS).map(({ cells }) => positionsOf(cells));
  // Con dos columnas ya es un encabezado; con una, un título suelto como «Producto» también lo parece.
  let row = candidates.findIndex(
    ({ positions }) => usable(positions) && Object.keys(positions).length > 1,
  );
  if (row < 0) row = candidates.findIndex(({ positions }) => usable(positions));
  const titleOf = (cell: Cell | undefined) => (cell?.text ?? '').slice(0, HEADER_LENGTH);
  if (row < 0) {
    const found = rows[0]!.cells.map(titleOf).filter(Boolean).join(', ').slice(0, 300);
    throw new ImportFileError('MISSING_COLUMNS', `Títulos que encontramos: ${found}.`);
  }
  const { positions, repeated } = candidates[row]!;
  const { cells } = rows[row]!;
  if (repeated.length) {
    throw new ImportFileError('REPEATED_COLUMNS', `Columnas repetidas: ${repeated.join(', ')}.`);
  }
  const used = new Set(Object.values(positions));
  return {
    row,
    positions,
    titles: Object.fromEntries(
      Object.entries(positions).map(([column, index]) => [column, titleOf(cells[index])]),
    ),
    ignored: Array.from(cells, (cell, index) => (used.has(index) ? '' : titleOf(cell))).filter(
      Boolean,
    ),
  };
}
