import type {
  AVAILABILITIES,
  ImportColumn,
  ImportOperation,
  ImportSkipReason,
  PRICE_TYPES,
  PRODUCT_UNITS,
} from '@marketplace/contracts';
import { plain, type Header } from './columns.js';
import { cut, type Cell, type SheetRow } from './table.js';
import { AVAILABILITY_TEXTS, choose, parsePrice, PRICE_TYPE_TEXTS, UNIT_TEXTS } from './values.js';

const RECEIVED_LENGTH = 200;

export interface ImportCategory {
  id: string;
  name: string;
  slug: string;
}

/** Nulo significa «no informado»: al actualizar no borra lo que ya existe. */
export interface ImportedProduct {
  title: string | null;
  description: string | null;
  categoryId: string | null;
  brand: string | null;
  modelReference: string | null;
  priceType: (typeof PRICE_TYPES)[number] | null;
  priceAmount: number | null;
  unit: (typeof PRODUCT_UNITS)[number] | null;
  availability: (typeof AVAILABILITIES)[number] | null;
}

export interface RowError {
  column: ImportColumn | null;
  code: string;
  message: string;
  value: string | null;
}

export interface CheckedRow {
  rowNumber: number;
  raw: Partial<Record<ImportColumn, string>>;
  data: ImportedProduct;
  externalRef: string | null;
  /** Excel guardó el código como número. */
  numericCode: boolean;
  errors: RowError[];
}

/** Lo que la base sabe de cada fila (`app.match_import_rows`). */
export interface RowMatch {
  fingerprint: string | null;
  listingId: string | null;
  listingType: string | null;
  listingStatus: string | null;
  similarAny: boolean;
  similarWithoutCode: boolean;
}

export interface DecidedRow extends CheckedRow {
  fingerprint: string | null;
  operation: ImportOperation | null;
  skipReason: ImportSkipReason | null;
  listingId: string | null;
}

/** Revisa cada celda por separado, sin consultar el catálogo. */
export function checkRows(
  rows: SheetRow[],
  header: Header,
  categories: ImportCategory[],
): CheckedRow[] {
  const byName = new Map(
    categories.flatMap(({ id, name, slug }) => [
      [plain(name), id],
      [plain(slug), id],
    ]),
  );
  return rows.map(({ number, cells }) => checkRow(number, cells, header, byName));
}

function checkRow(
  rowNumber: number,
  cells: (Cell | undefined)[],
  { positions }: Header,
  categories: Map<string, string>,
): CheckedRow {
  const raw: CheckedRow['raw'] = {};
  const errors: RowError[] = [];
  const cellOf = (column: ImportColumn) => {
    const position = positions[column];
    return position === undefined ? undefined : cells[position];
  };
  const fail = (column: ImportColumn, code: string, message: string) => {
    errors.push({
      column,
      code,
      message,
      value: raw[column] === undefined ? null : cut(raw[column], RECEIVED_LENGTH),
    });
    return null;
  };
  /** Celda con contenido utilizable. De una demasiado larga solo se guarda el comienzo. */
  const read = (column: ImportColumn, max = RECEIVED_LENGTH): Cell | null => {
    const cell = cellOf(column);
    if (!cell) return null;
    raw[column] = cut(cell.text, Math.max(max, RECEIVED_LENGTH));
    if (cell.error) {
      return fail(column, 'CELL_ERROR', 'La celda tiene un error de Excel. Corrige la fórmula.');
    }
    if (cell.text.length > max) {
      return fail(
        column,
        'TOO_LONG',
        `Debe tener máximo ${max.toLocaleString('es-CO')} caracteres.`,
      );
    }
    return cell;
  };
  const text = (column: ImportColumn, max: number, min = 1) => {
    const value = read(column, max)?.text;
    if (value === undefined) return null;
    if (value.length < min) {
      return fail(column, 'TOO_SHORT', `Debe tener al menos ${min} caracteres.`);
    }
    return value;
  };
  const option = <T extends string>(column: ImportColumn, texts: Record<T, string[]>) => {
    const value = read(column)?.text;
    if (value === undefined) return null;
    const accepted = Object.values<string[]>(texts).map(([first]) => first);
    return (
      choose(texts, value) ??
      fail(column, 'UNKNOWN_OPTION', `No se reconoce. Usa: ${accepted.join(', ')}.`)
    );
  };

  const externalRef = text('codigo', 60);
  const data: ImportedProduct = {
    title: text('nombre', 140, 5),
    description: text('descripcion', 5000),
    categoryId: null,
    brand: text('marca', 80),
    modelReference: text('referencia', 80),
    priceType: option('tipo_precio', PRICE_TYPE_TEXTS),
    priceAmount: null,
    unit: option('unidad', UNIT_TEXTS),
    availability: option('disponibilidad', AVAILABILITY_TEXTS),
  };
  const category = read('categoria')?.text;
  if (category !== undefined) {
    data.categoryId =
      categories.get(plain(category)) ??
      fail(
        'categoria',
        'UNKNOWN_CATEGORY',
        'No existe. Copia un nombre de la lista de categorías.',
      );
  }
  checkPrice(data, read('precio'), fail);
  return {
    rowNumber,
    raw,
    data,
    externalRef,
    numericCode: externalRef !== null && cellOf('codigo')?.numeric === true,
    errors,
  };
}

function checkPrice(
  data: ImportedProduct,
  cell: Cell | null,
  fail: (column: ImportColumn, code: string, message: string) => null,
) {
  // «A consultar» en la columna del precio es lo mismo que en la del tipo.
  const asked = cell !== null && choose(PRICE_TYPE_TEXTS, cell.text) === 'ON_REQUEST';
  if (cell && !asked) {
    const price = parsePrice(cell);
    if (typeof price === 'string') return fail('precio', 'INVALID_PRICE', price);
    if (data.priceType === 'ON_REQUEST') {
      return fail(
        'precio',
        'PRICE_CONFLICT',
        'El tipo es «a consultar». Quita el precio o el tipo.',
      );
    }
    data.priceAmount = price;
  } else if (data.priceType === 'FIXED' || data.priceType === 'FROM') {
    return fail('precio', 'PRICE_REQUIRED', 'Falta el precio para ese tipo de precio.');
  } else if (asked) {
    data.priceType = 'ON_REQUEST';
  }
  return null;
}

/**
 * Decide qué pasaría con cada fila (documento 05, F6), como si se importaran en orden: la primera
 * sin código se crea y sus repetidas se omiten.
 */
export function decideRows(rows: CheckedRow[], matches: Map<number, RowMatch>): DecidedRow[] {
  const codeOf = (row: CheckedRow) => row.externalRef?.toUpperCase();
  const uses = Map.groupBy(rows, codeOf);
  const seen = new Set<string>();
  const seenWithoutCode = new Set<string>();

  return rows.map((row) => {
    const match = matches.get(row.rowNumber);
    const fingerprint = match?.fingerprint ?? null;
    const errors = [...row.errors];
    const decided = (rest: Partial<DecidedRow> = {}): DecidedRow => ({
      ...row,
      errors,
      fingerprint,
      operation: null,
      skipReason: null,
      listingId: null,
      ...rest,
    });
    const repeated = row.externalRef === null ? [] : uses.get(codeOf(row))!;
    if (repeated.length > 1) {
      const others = repeated.filter((item) => item !== row).map((item) => item.rowNumber);
      errors.push({
        column: 'codigo',
        code: 'REPEATED_CODE',
        message: `El código se repite en ${others.length > 1 ? 'las filas' : 'la fila'} ${others
          .slice(0, 5)
          .join(', ')}${others.length > 5 ? ' y otras' : ''}.`,
        value: row.externalRef,
      });
    }
    if (match?.listingId) {
      if (match.listingType !== 'PRODUCT') {
        errors.push({
          column: 'codigo',
          code: 'CODE_OF_SERVICE',
          message: 'Ya usas ese código en un servicio. Aquí solo se importan productos.',
          value: row.externalRef,
        });
      }
      if (errors.length) return decided();
      return match.listingStatus === 'ARCHIVED'
        ? decided({ skipReason: 'ARCHIVED_LISTING' })
        : decided({ operation: 'UPDATE', listingId: match.listingId });
    }
    // Un producto nuevo necesita lo mismo que en el formulario.
    for (const [column, value] of [
      ['nombre', row.data.title],
      ['categoria', row.data.categoryId],
    ] as const) {
      if (value === null && !errors.some((error) => error.column === column)) {
        errors.push({
          column,
          code: 'REQUIRED',
          message: 'Es obligatorio para un producto nuevo.',
          value: null,
        });
      }
    }
    if (errors.length) return decided();
    const similar = row.externalRef
      ? match?.similarWithoutCode || seenWithoutCode.has(fingerprint!)
      : match?.similarAny || seen.has(fingerprint!);
    if (similar) return decided({ skipReason: 'POSSIBLE_DUPLICATE' });
    seen.add(fingerprint!);
    if (!row.externalRef) seenWithoutCode.add(fingerprint!);
    return decided({ operation: 'CREATE' });
  });
}
