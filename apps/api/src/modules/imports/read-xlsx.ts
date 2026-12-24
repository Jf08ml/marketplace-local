import { setImmediate as breathe } from 'node:timers/promises';
import { unzipSync } from 'fflate';
import { SaxesParser } from 'saxes';
import { ImportFileError, TableBuilder, type Cell, type SheetRow } from './table.js';

/** Suma de lo descomprimido. Un archivo de pocos kilobytes puede ocupar gigabytes al abrirse. */
const MAX_UNZIPPED = 25 * 1024 * 1024;
const CHUNK = 64 * 1024;

/** `x:row` y `row` son la misma etiqueta. */
const local = (name: string) => name.slice(name.indexOf(':') + 1);

/**
 * Extrae solo las partes pedidas. El tamaño que declara el archivo limita la memoria aunque mienta:
 * fflate reserva ese espacio y no lo amplía.
 */
function unzip(input: Buffer, wanted: string[]): Record<string, Uint8Array> {
  let total = 0;
  try {
    return unzipSync(input, {
      filter: ({ name, originalSize }) => {
        if (!wanted.includes(name)) return false;
        total += originalSize;
        if (total > MAX_UNZIPPED) throw new ImportFileError('TOO_LARGE');
        return true;
      },
    });
  } catch (error) {
    throw error instanceof ImportFileError ? error : new ImportFileError('UNREADABLE');
  }
}

interface Handlers {
  open?: (tag: string, attributes: Record<string, string>) => void;
  text?: (text: string) => void;
  close?: (tag: string) => void;
}

/** Por partes, para no detener el resto del proceso. No resuelve entidades propias del archivo. */
async function readXml(content: Uint8Array | undefined, on: Handlers, signal?: AbortSignal) {
  if (!content) throw new ImportFileError('UNREADABLE');
  const decoder = new TextDecoder('utf-8', { fatal: true });
  const parser = new SaxesParser();
  parser.on('error', () => {
    throw new ImportFileError('UNREADABLE');
  });
  parser.on('opentag', ({ name, attributes }) => on.open?.(local(name), attributes));
  parser.on('text', (text) => on.text?.(text));
  parser.on('cdata', (text) => on.text?.(text));
  parser.on('closetag', ({ name }) => on.close?.(local(name)));
  for (let start = 0; start < content.length; start += CHUNK) {
    const end = start + CHUNK;
    let text: string;
    try {
      text = decoder.decode(content.subarray(start, end), { stream: end < content.length });
    } catch {
      throw new ImportFileError('UNREADABLE');
    }
    parser.write(text);
    await breathe();
    signal?.throwIfAborted();
  }
  parser.close();
}

/** Excel escribe así los caracteres que XML no admite. */
const unescape = (text: string) =>
  text.replace(/_x([0-9A-F]{4})_/gi, (_, code: string) =>
    String.fromCharCode(Number.parseInt(code, 16)),
  );

/** Primera hoja visible. */
async function sheetPath(input: Buffer): Promise<string> {
  const WORKBOOK = 'xl/workbook.xml';
  const RELATIONS = 'xl/_rels/workbook.xml.rels';
  const parts = unzip(input, [WORKBOOK, RELATIONS]);
  let relation: string | undefined;
  await readXml(parts[WORKBOOK], {
    open: (tag, attributes) => {
      if (tag !== 'sheet' || relation || (attributes.state ?? 'visible') !== 'visible') return;
      relation = Object.entries(attributes).find(([name]) => /:id$/.test(name))?.[1];
    },
  });
  let target: string | undefined;
  await readXml(parts[RELATIONS], {
    open: (tag, { Id, Target }) => {
      if (tag === 'Relationship' && Id === relation) target = Target;
    },
  });
  if (!relation || !target) throw new ImportFileError('UNREADABLE');
  return target.startsWith('/') ? target.slice(1) : `xl/${target}`;
}

async function readSharedStrings(content: Uint8Array | undefined, signal?: AbortSignal) {
  const strings: string[] = [];
  if (!content) return strings;
  let current = '';
  let inText = false;
  // Guía de pronunciación de otros idiomas: no es parte del texto.
  let phonetic = false;
  await readXml(
    content,
    {
      open: (tag) => {
        if (tag === 'si') current = '';
        else if (tag === 'rPh') phonetic = true;
        inText = tag === 't';
      },
      text: (text) => {
        if (inText && !phonetic) current += text;
      },
      close: (tag) => {
        inText = false;
        if (tag === 'rPh') phonetic = false;
        else if (tag === 'si') strings.push(unescape(current));
      },
    },
    signal,
  );
  return strings;
}

/** `B12` → 1. Nulo si no trae letras. */
function columnIndex(reference: string | undefined): number | null {
  const letters = /^[A-Z]{1,3}(?=\d+$)/.exec(reference ?? '')?.[0];
  if (!letters) return null;
  return [...letters].reduce((sum, letter) => sum * 26 + letter.charCodeAt(0) - 64, 0) - 1;
}

function cellOf(type: string | undefined, value: string, strings: string[]): Cell {
  switch (type) {
    case 's':
      return { text: strings[Number(value)] ?? '' };
    case 'inlineStr':
    case 'str':
    case 'd':
      return { text: unescape(value) };
    case 'b':
      return { text: value === '1' ? 'VERDADERO' : value && 'FALSO' };
    case 'e':
      return { text: value, error: true };
    default: {
      const number = Number(value);
      return value.trim() && Number.isFinite(number)
        ? { text: String(number), numeric: true }
        : { text: value };
    }
  }
}

/**
 * Lector mínimo de .xlsx: solo textos y valores de la primera hoja visible. No ejecuta fórmulas ni
 * macros; de una fórmula toma el último resultado guardado.
 */
export async function readXlsx(input: Buffer, signal?: AbortSignal): Promise<SheetRow[]> {
  const path = await sheetPath(input);
  const STRINGS = 'xl/sharedStrings.xml';
  const parts = unzip(input, [path, STRINGS]);
  const strings = await readSharedStrings(parts[STRINGS], signal);
  const table = new TableBuilder();
  let row = 0;
  let column = -1;
  let cells: (Cell | undefined)[] = [];
  let type: string | undefined;
  let value = '';
  let inValue = false;
  let phonetic = false;
  await readXml(
    parts[path],
    {
      open: (tag, attributes) => {
        if (tag === 'row') {
          const number = Number(attributes.r);
          row = Number.isInteger(number) && number > row && number <= 1_048_576 ? number : row + 1;
          column = -1;
          cells = [];
        } else if (tag === 'c') {
          column = columnIndex(attributes.r) ?? column + 1;
          type = attributes.t;
          value = '';
        } else if (tag === 'rPh') {
          phonetic = true;
        }
        inValue = !phonetic && (tag === 'v' || tag === 't');
      },
      text: (text) => {
        if (inValue) value += text;
      },
      close: (tag) => {
        inValue = false;
        if (tag === 'rPh') phonetic = false;
        else if (tag === 'c') cells[column] = cellOf(type, value, strings);
        else if (tag === 'row') table.add(row, cells);
      },
    },
    signal,
  );
  return table.rows;
}
