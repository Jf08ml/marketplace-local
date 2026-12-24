import { Readable } from 'node:stream';
import { setImmediate as breathe } from 'node:timers/promises';
import { parse } from 'csv-parse';
import { recognizedColumns } from './columns.js';
import { ImportFileError, TableBuilder, type SheetRow } from './table.js';

/** Incluye las filas vacías intercaladas. */
const MAX_RECORDS = 20_000;
const SAMPLE_RECORDS = 20;
/** Las columnas de una hoja de Excel. */
const MAX_FIELDS = 16_384;
const CHUNK = 16 * 1024;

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

/** Sin las filas vacías del final, que Excel exporta por miles. */
function withoutEmptyTail(text: string): string {
  let end = text.length;
  while (end > 0 && ' ;,\t\r\n'.includes(text[end - 1]!)) end -= 1;
  return text.slice(0, end);
}

/** Por partes, para no detener el resto del proceso. */
async function* chunks(text: string, signal?: AbortSignal) {
  for (let start = 0; start < text.length; start += CHUNK) {
    yield text.slice(start, start + CHUNK);
    await breathe();
    signal?.throwIfAborted();
  }
}

async function rowsOf(
  text: string,
  delimiter: string,
  limit: number,
  signal?: AbortSignal,
): Promise<SheetRow[]> {
  const source = Readable.from(chunks(text, signal));
  // `pipe` no pasa los errores: sin esto, una lectura cancelada nunca terminaría.
  source.on('error', (error) => parser.destroy(error));
  const parser = parse({
    delimiter,
    relax_column_count: true,
    // `Tubo 1/2"` sin comillas alrededor es normal en una ferretería.
    relax_quotes: true,
    // Antes de reunir la fila: una sola puede traer millones de separadores.
    cast: (value, { index }) => {
      if (index >= MAX_FIELDS) throw new ImportFileError('TOO_MANY_COLUMNS');
      return value;
    },
  });
  const table = new TableBuilder();
  let number = 0;
  try {
    for await (const record of source.pipe(parser) as AsyncIterable<string[]>) {
      number += 1;
      table.add(
        number,
        record.map((value) => ({ text: value })),
      );
      if (number === limit) break;
    }
  } catch (error) {
    signal?.throwIfAborted();
    throw error instanceof ImportFileError ? error : new ImportFileError('UNREADABLE');
  } finally {
    source.destroy();
  }
  if (number === MAX_RECORDS) throw new ImportFileError('TOO_MANY_ROWS');
  return table.rows;
}

export async function readCsv(input: Buffer, signal?: AbortSignal): Promise<SheetRow[]> {
  const text = withoutEmptyTail(decode(input));
  if (!/[\p{L}\p{N}]/u.test(text)) throw new ImportFileError('EMPTY');
  const options = [];
  for (const delimiter of [';', ',']) {
    try {
      const sample = await rowsOf(text, delimiter, SAMPLE_RECORDS, signal);
      const width = Math.max(0, ...sample.map(({ cells }) => cells.length));
      options.push({ delimiter, known: recognizedColumns(sample), width });
    } catch (error) {
      if (!(error instanceof ImportFileError)) throw error;
      // Con demasiadas columnas quizá es el separador correcto, salvo que el otro reconozca alguna.
      options.push({ delimiter, known: error.code === 'TOO_MANY_COLUMNS' ? 0.5 : -1, width: 0 });
    }
  }
  const [best] = options.sort((a, b) => b.known - a.known || b.width - a.width);
  return rowsOf(text, best!.delimiter, MAX_RECORDS, signal);
}
