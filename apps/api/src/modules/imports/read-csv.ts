import { parse } from 'csv-parse/sync';
import { recognizedColumns } from './columns.js';
import { ImportFileError, TableBuilder, type SheetRow } from './table.js';

/** Incluye filas vacías, que Excel exporta por miles. */
const MAX_RECORDS = 100_000;
const SAMPLE_RECORDS = 20;

/** UTF-8 si es válido; si no, Windows-1252, lo que guarda Excel en español. */
function decode(input: Buffer): string {
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(input);
  } catch {
    text = new TextDecoder('windows-1252').decode(input);
  }
  // Un archivo binario o en UTF-16 no es un listado.
  if (text.includes('\0')) throw new ImportFileError('UNREADABLE');
  return text;
}

function rowsOf(text: string, delimiter: string, to: number): SheetRow[] {
  let records: string[][];
  try {
    records = parse(text, {
      delimiter,
      to,
      relax_column_count: true,
      // `Tubo 1/2"` sin comillas alrededor es normal en una ferretería.
      relax_quotes: true,
    });
  } catch {
    throw new ImportFileError('UNREADABLE');
  }
  if (records.length === MAX_RECORDS) throw new ImportFileError('TOO_MANY_ROWS');
  const table = new TableBuilder();
  records.forEach((record, index) =>
    table.add(
      index + 1,
      record.map((value) => ({ text: value })),
    ),
  );
  return table.rows;
}

export function readCsv(input: Buffer): SheetRow[] {
  const text = decode(input);
  if (!/[\p{L}\p{N}]/u.test(text)) throw new ImportFileError('EMPTY');
  const [best] = [';', ',']
    .map((delimiter) => {
      try {
        const sample = rowsOf(text, delimiter, SAMPLE_RECORDS);
        const width = Math.max(0, ...sample.map(({ cells }) => cells.length));
        return { delimiter, known: recognizedColumns(sample), width };
      } catch (error) {
        // Con demasiadas columnas quizá es el separador correcto, salvo que el otro reconozca alguna.
        const wide = (error as ImportFileError).code === 'TOO_MANY_COLUMNS';
        return { delimiter, known: wide ? 0.5 : -1, width: 0 };
      }
    })
    .sort((a, b) => b.known - a.known || b.width - a.width);
  return rowsOf(text, best!.delimiter, MAX_RECORDS);
}
