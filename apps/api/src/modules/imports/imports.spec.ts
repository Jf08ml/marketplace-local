import { IMPORT_COLUMNS, MAX_IMPORT_ROWS } from '@marketplace/contracts';
import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { findHeader } from './columns.js';
import { detectFormat, readRows } from './read-file.js';
import type { ImportFileError } from './table.js';
import { csvTemplate, xlsxTemplate } from './template.js';
import { checkRows, decideRows, type RowMatch } from './validate-rows.js';
import { parsePrice } from './values.js';

const read = async (input: Buffer | string) => {
  const buffer = Buffer.from(input as string);
  return readRows(buffer, detectFormat(buffer));
};
const texts = async (input: Buffer | string) =>
  (await read(input)).map(({ number, cells }) => [number, ...cells.map((cell) => cell?.text)]);
const failure = async (work: () => unknown) => {
  try {
    await work();
  } catch (error) {
    return (error as ImportFileError).code;
  }
  return null;
};

const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
/** Libro mínimo con el XML de su hoja. */
const xlsx = (sheet: string, extra: Record<string, string> = {}) =>
  Buffer.from(
    zipSync(
      Object.fromEntries(
        Object.entries({
          'xl/workbook.xml': `<workbook xmlns:r="${REL}"><sheets><sheet name="Oculta" state="hidden" r:id="rId9"/><sheet name="Hoja" r:id="rId1"/></sheets></workbook>`,
          'xl/_rels/workbook.xml.rels':
            '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>',
          'xl/worksheets/sheet1.xml': `<worksheet><sheetData>${sheet}</sheetData></worksheet>`,
          ...extra,
        }).map(([name, content]) => [name, strToU8(content)]),
      ),
    ),
  );

describe('CSV', () => {
  it('detecta el separador y conserva el número de fila de la hoja', async () => {
    expect(await texts('codigo;nombre;precio\n\nA1;Codo 1/2, PVC;1.200\n')).toEqual([
      [1, 'codigo', 'nombre', 'precio'],
      [3, 'A1', 'Codo 1/2, PVC', '1.200'],
    ]);
    expect(await texts('codigo,nombre\nA1,"Codo, blanco"')).toEqual([
      [1, 'codigo', 'nombre'],
      [2, 'A1', 'Codo, blanco'],
    ]);
  });

  it('lee UTF-8 con marca y Windows-1252', async () => {
    const text = 'nombre;categoria\nPeña;Plomería';
    const expected = [
      [1, 'nombre', 'categoria'],
      [2, 'Peña', 'Plomería'],
    ];
    expect(await texts(`\ufeff${text}`)).toEqual(expected);
    expect(await texts(Buffer.from(text, 'latin1'))).toEqual(expected);
  });

  it('ignora las filas vacías del final, aunque sean miles', async () => {
    expect(await texts(`nombre;precio\nCodo;900\n${';\r\n'.repeat(500_000)}`)).toHaveLength(2);
  });

  it('no detiene el resto del proceso y se puede cancelar', async () => {
    const input = Buffer.from(`nombre;precio\n${'Codo;900\n\n\n\n'.repeat(1_900)}`);
    let turns = 0;
    const count = setInterval(() => (turns += 1), 1);
    await readRows(input, 'CSV');
    clearInterval(count);
    expect(turns).toBeGreaterThan(1);
    await expect(readRows(input, 'CSV', AbortSignal.abort())).rejects.toThrow('aborted');
  });

  it('admite las pulgadas sin comillas alrededor', async () => {
    expect((await texts('nombre;precio\nTubo 1/2" PVC;900'))[1]).toEqual([
      2,
      'Tubo 1/2" PVC',
      '900',
    ]);
  });

  it('quita los caracteres invisibles, que la base no admite', async () => {
    expect((await texts('nombre;marca\nCo\u0007do\u200b\u00a0fino;x'))[1]).toEqual([
      2,
      'Codo fino',
      'x',
    ]);
  });

  it.each([
    ['vacío', '', 'EMPTY'],
    ['sin texto', ';;\n;;\n', 'EMPTY'],
    ['binario', 'a\0b;c', 'UNREADABLE'],
    ['comillas sin cerrar', 'nombre;marca\n"Codo;x', 'UNREADABLE'],
    ['Excel antiguo', Buffer.from('d0cf11e0a1b11ae1', 'hex'), 'OLD_EXCEL'],
    [
      'demasiadas columnas',
      Array.from({ length: 31 }, (_, i) => `c${i}`).join(';'),
      'TOO_MANY_COLUMNS',
    ],
    ['demasiadas filas', 'nombre\n'.repeat(MAX_IMPORT_ROWS + 20), 'TOO_MANY_ROWS'],
    ['muchísimas filas vacías', `nombre${'\n'.repeat(1_000_000)}Codo`, 'TOO_MANY_ROWS'],
    [
      'una fila de un millón de celdas',
      `nombre;precio\nCodo${';'.repeat(1e6)}x`,
      'TOO_MANY_COLUMNS',
    ],
    ['más de 5 MB', Buffer.alloc(5 * 1024 * 1024 + 1, 'a'), 'TOO_LARGE'],
  ])('rechaza un archivo %s', async (_, input, code) => {
    expect(await failure(() => read(input))).toBe(code);
  });
});

describe('XLSX', () => {
  it('lee textos, números y fórmulas de la primera hoja visible', async () => {
    const book = xlsx(
      `<row r="2"><c r="A2" t="s"><v>0</v></c><c r="C2" t="inlineStr"><is><r><t>Pre</t></r><r><t>cio</t></r></is></c></row>
       <row r="5"><c r="A5" t="s"><v>1</v></c><c r="B5"><v>7702345678901</v></c><c r="C5"><f>1+1</f><v>85000</v></c><c r="D5" t="e"><v>#N/A</v></c></row>`,
      {
        'xl/sharedStrings.xml':
          '<sst><si><t>nombre</t></si><si><t>Codo &amp; tee_x000D_</t><rPh><t>no</t></rPh></si></sst>',
      },
    );
    expect(await texts(book)).toEqual([
      [2, 'nombre', undefined, 'Precio'],
      [5, 'Codo & tee', '7702345678901', '85000', '#N/A'],
    ]);
    const [, row] = await read(book);
    expect(row!.cells[1]).toMatchObject({ numeric: true });
    expect(row!.cells[3]).toMatchObject({ error: true });
  });

  it('acepta etiquetas con prefijo y celdas sin posición', async () => {
    const book = xlsx('', {
      'xl/worksheets/sheet1.xml':
        '<x:worksheet xmlns:x="m"><x:sheetData><x:row><x:c t="str"><x:v>a</x:v></x:c><x:c><x:v>2</x:v></x:c></x:row></x:sheetData></x:worksheet>',
    });
    expect(await texts(book)).toEqual([[1, 'a', '2']]);
  });

  it('no abre un archivo que ocupa demasiado descomprimido', async () => {
    const bomb = xlsx('', { 'xl/worksheets/sheet1.xml': ' '.repeat(26 * 1024 * 1024) });
    expect(bomb.length).toBeLessThan(200_000);
    expect(await failure(() => read(bomb))).toBe('TOO_LARGE');
    // El mismo, declarando que ocupa 1000 bytes.
    const lie = Buffer.from(bomb);
    const size = Buffer.alloc(4);
    size.writeUInt32LE(26 * 1024 * 1024);
    for (let at = lie.indexOf(size); at >= 0; at = lie.indexOf(size, at))
      lie.writeUInt32LE(1000, at);
    expect(await failure(() => read(lie))).toBe('UNREADABLE');
  });

  it('un texto enorme repetido en muchas celdas no agota la memoria', async () => {
    const cells = Array.from(
      { length: 1000 },
      (_, i) => `<row r="${i + 1}"><c t="s"><v>0</v></c></row>`,
    );
    const book = xlsx(cells.join(''), {
      'xl/sharedStrings.xml': `<sst><si><t>${'a'.repeat(30_000)}</t></si></sst>`,
    });
    expect(await failure(() => read(book))).toBe('TOO_LARGE');
  });

  it.each([
    ['etiquetas anidadas', '<a>'.repeat(1_000), 'UNREADABLE'],
    ['una etiqueta sin fin', `<a ${'b="" '.repeat(500_000)}/>`, 'TOO_LARGE'],
    ['un comentario sin fin', `<!--${'a'.repeat(3e6)}`, 'TOO_LARGE'],
    [
      'un texto por trozos',
      `<row><c t="str"><v>${'<![CDATA[a]]>'.repeat(300_000)}</v></c></row>`,
      'TOO_LARGE',
    ],
    [
      'un texto escapado',
      `<row><c t="str"><v>${'_x0041_'.repeat(500_000)}</v></c></row>`,
      'TOO_LARGE',
    ],
    ['una fila sin fin', `<row>${'<c><v>1</v></c>'.repeat(200_000)}</row>`, 'TOO_MANY_COLUMNS'],
  ])('corta la lectura de %s', async (_, sheet, code) => {
    expect(await failure(() => read(xlsx(sheet)))).toBe(code);
  });

  it('las celdas vacías no ocupan memoria ni cuentan como columnas', async () => {
    const book = xlsx(`<row><c t="str"><v>nombre</v></c>${'<c/>'.repeat(200_000)}</row>`);
    expect(await texts(book)).toEqual([[1, 'nombre']]);
  });

  it('limita los textos compartidos, también los vacíos', async () => {
    const book = xlsx('', { 'xl/sharedStrings.xml': `<sst>${'<si/>'.repeat(300_001)}</sst>` });
    expect(await failure(() => read(book))).toBe('TOO_LARGE');
  });

  it('la hoja no puede apuntar fuera del archivo', async () => {
    for (const target of ['https://ejemplo.test/a.xml', '../../../etc/passwd', '/__proto__']) {
      const book = xlsx('', {
        'xl/_rels/workbook.xml.rels': `<Relationships><Relationship Id="rId1" Target="${target}"/></Relationships>`,
      });
      expect(await failure(() => read(book))).toBe('UNREADABLE');
    }
  });

  it('no resuelve entidades definidas por el archivo', async () => {
    const book = xlsx('', {
      'xl/worksheets/sheet1.xml':
        '<!DOCTYPE x [<!ENTITY e SYSTEM "file:///etc/passwd">]><worksheet><row><c t="str"><v>&e;</v></c></row></worksheet>',
    });
    expect(await failure(() => read(book))).toBe('UNREADABLE');
  });

  it.each([
    ['cortado', () => xlsx('<row><c><v>1</v></c></row>').subarray(0, 300)],
    ['sin hoja', () => Buffer.from(zipSync({ 'a.txt': strToU8('a') }))],
    ['con XML dañado', () => xlsx('<row><c></row>')],
  ])('rechaza un archivo %s', async (_, book) => {
    expect(await failure(() => read(book()))).toBe('UNREADABLE');
  });
});

describe('plantillas', () => {
  it('se pueden volver a leer y solo traen el encabezado', async () => {
    for (const template of [csvTemplate(), xlsxTemplate(['Pintura & más'])]) {
      const rows = await read(template);
      expect(rows).toHaveLength(1);
      expect(Object.keys(findHeader(rows).positions)).toEqual([...IMPORT_COLUMNS]);
    }
  });
});

describe('encabezado', () => {
  it('acepta títulos parecidos, ignora los demás y salta el nombre del negocio', async () => {
    const rows = await read(
      'Producto;;\nCódigo;PRODUCTO;Precio de venta;Costo\nA;Codo de prueba;1;2',
    );
    expect(findHeader(rows)).toEqual({
      row: 1,
      positions: { codigo: 0, nombre: 1, precio: 2 },
      titles: { codigo: 'Código', nombre: 'PRODUCTO', precio: 'Precio de venta' },
      ignored: ['Costo'],
    });
  });

  it('el título exacto gana; dos parecidos no se adivinan', async () => {
    const exact = await read('nombre;valor;precio\n');
    expect(findHeader(exact).positions.precio).toBe(2);
    const doubt = await read('nombre;valor;precio unitario\n');
    expect(await failure(() => findHeader(doubt))).toBe('REPEATED_COLUMNS');
    expect(await failure(async () => findHeader(await read('cosa;valor\n')))).toBe(
      'MISSING_COLUMNS',
    );
  });
});

describe('parsePrice', () => {
  it.each([
    '85.000',
    '85000',
    '$ 85.000',
    '85,000',
    '85.000,00',
    '85,000.00',
    '85000.00',
    'COP 85000',
    '85 000 pesos',
  ])('lee %s', (text) => expect(parsePrice({ text })).toBe(85000));
  it.each([
    '85.5',
    '1.50',
    '85.00.0',
    '1.2345',
    '85,50',
    '-85000',
    '85mil',
    '10000-12000',
    '0',
    '99999999999',
  ])('no adivina %s', (text) => expect(parsePrice({ text })).toEqual(expect.any(String)));
  it('un número de Excel no tiene separadores que interpretar', () => {
    expect(parsePrice({ text: '84999.99999999999', numeric: true })).toBe(85000);
    expect(parsePrice({ text: '85.5', numeric: true })).toEqual(expect.any(String));
  });
});

describe('filas', () => {
  const NONE: RowMatch = {
    fingerprint: null,
    listingId: null,
    listingType: null,
    listingStatus: null,
    similarAny: false,
    similarWithoutCode: false,
  };
  /** La huella de prueba es el nombre. */
  async function decide(csv: string, known: Record<number, Partial<RowMatch>> = {}) {
    const rows = await read(csv);
    const header = findHeader(rows);
    const checked = checkRows(rows.slice(header.row + 1), header, [
      { id: 'c1', name: 'Pintura', slug: 'pintura' },
    ]);
    return decideRows(
      checked,
      new Map(
        checked.map((row) => [
          row.rowNumber,
          { ...NONE, fingerprint: row.data.title, ...known[row.rowNumber] },
        ]),
      ),
    );
  }
  const problems = (rows: Awaited<ReturnType<typeof decide>>) =>
    rows.flatMap((row) => row.errors.map((error) => [row.rowNumber, error.column, error.code]));

  it('prepara los datos y deja nulo lo no informado', async () => {
    const [full, short] = await decide(
      'codigo;nombre;categoria;tipo precio;precio;unidad;disponibilidad\n' +
        ' a1 ;Brocha de 2";PINTURA;desde;$ 9.500;Und;Sí\n;Rodillo fino;pintura;;a consultar;;',
    );
    expect(full).toMatchObject({
      externalRef: 'a1',
      operation: 'CREATE',
      data: {
        title: 'Brocha de 2"',
        categoryId: 'c1',
        priceType: 'FROM',
        priceAmount: 9500,
        unit: 'UNIT',
        availability: 'IN_STOCK',
        brand: null,
      },
    });
    expect(short!.data).toMatchObject({ priceType: 'ON_REQUEST', priceAmount: null, unit: null });
  });

  it('explica cada error con su columna y su valor', async () => {
    const rows = await decide(
      'nombre;categoria;tipo_precio;precio;unidad;disponibilidad\n' +
        'Uno;Otra;fijo;;galón;12\nBrocha fina;Pintura;a consultar;500;;\n;;;1,5;;',
    );
    expect(problems(rows)).toEqual([
      [2, 'nombre', 'TOO_SHORT'],
      [2, 'unidad', 'UNKNOWN_OPTION'],
      [2, 'disponibilidad', 'UNKNOWN_OPTION'],
      [2, 'categoria', 'UNKNOWN_CATEGORY'],
      [2, 'precio', 'PRICE_REQUIRED'],
      [3, 'precio', 'PRICE_CONFLICT'],
      [4, 'precio', 'INVALID_PRICE'],
      [4, 'nombre', 'REQUIRED'],
      [4, 'categoria', 'REQUIRED'],
    ]);
    expect(rows[2]!.errors[0]!.value).toBe('1,5');
  });

  it('dos filas con el mismo código son inválidas ambas', async () => {
    const rows = await decide(
      'codigo;nombre;categoria\nab1;Brocha fina;Pintura\nAB1;Rodillo fino;Pintura\n0ab1;Tercera cosa;Pintura',
    );
    expect(problems(rows)).toEqual([
      [2, 'codigo', 'REPEATED_CODE'],
      [3, 'codigo', 'REPEATED_CODE'],
    ]);
    expect(rows[2]!.operation).toBe('CREATE');
  });

  it('con código conocido actualiza sin exigir lo demás', async () => {
    const listing = { listingId: 'l1', listingType: 'PRODUCT', listingStatus: 'PAUSED' };
    const csv = 'codigo;nombre;precio\nA1;;500';
    expect((await decide(csv, { 2: listing }))[0]).toMatchObject({
      operation: 'UPDATE',
      listingId: 'l1',
      errors: [],
    });
    expect((await decide(csv, { 2: { ...listing, listingStatus: 'ARCHIVED' } }))[0]).toMatchObject({
      operation: null,
      skipReason: 'ARCHIVED_LISTING',
      errors: [],
    });
    expect(problems(await decide(csv, { 2: { ...listing, listingType: 'SERVICE' } }))).toEqual([
      [2, 'codigo', 'CODE_OF_SERVICE'],
    ]);
  });

  it('omite los posibles duplicados del catálogo y del mismo archivo', async () => {
    const rows = await decide(
      'codigo;nombre;categoria\n;Brocha fina;Pintura\n;Brocha fina;Pintura\nA1;Brocha fina;Pintura\n' +
        'A2;Rodillo fino;Pintura\nA3;Rodillo fino;Pintura\n;Rodillo fino;Pintura\n' +
        ';Lija gruesa;Pintura\nA4;Lija gruesa;Pintura\nA5;Espátula ancha;Pintura',
      // Con código solo importa coincidir con una publicación sin código.
      {
        8: { similarAny: true },
        9: { similarAny: true },
        10: { similarAny: true, similarWithoutCode: true },
      },
    );
    expect(rows.map((row) => row.skipReason ?? row.operation)).toEqual([
      'CREATE',
      'POSSIBLE_DUPLICATE',
      'POSSIBLE_DUPLICATE',
      'CREATE',
      'CREATE',
      'POSSIBLE_DUPLICATE',
      'POSSIBLE_DUPLICATE',
      'CREATE',
      'POSSIBLE_DUPLICATE',
    ]);
  });
});
