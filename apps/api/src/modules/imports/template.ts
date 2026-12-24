import { IMPORT_COLUMNS, type ImportColumn } from '@marketplace/contracts';
import { strToU8, zipSync } from 'fflate';
import { AVAILABILITY_TEXTS, PRICE_TYPE_TEXTS, UNIT_TEXTS } from './values.js';

const first = (texts: Record<string, string[]>) => Object.values(texts).map(([text]) => text!);
const OPTIONS: Partial<Record<ImportColumn, string[]>> = {
  tipo_precio: first(PRICE_TYPE_TEXTS),
  unidad: first(UNIT_TEXTS),
  disponibilidad: first(AVAILABILITY_TEXTS),
};
const HELP: Record<ImportColumn, [help: string, example: string]> = {
  codigo: [
    'Opcional. Código propio del producto. Con él, volver a subir el archivo actualiza el producto en vez de repetirlo.',
    'ASP-016',
  ],
  nombre: [
    'Obligatorio en productos nuevos. De 5 a 140 caracteres.',
    'Aspa para ventilador de 16"',
  ],
  descripcion: ['Opcional. Máximo 5.000 caracteres.', 'Plástica, de tres hojas.'],
  categoria: [
    'Obligatoria en productos nuevos. Un nombre de la lista de abajo.',
    'Repuestos para electrodomésticos',
  ],
  marca: ['Opcional.', 'Marca de ejemplo'],
  referencia: ['Opcional. Referencia o modelo del fabricante.', 'VT-16'],
  tipo_precio: [
    `Opcional: ${OPTIONS.tipo_precio!.join(', ')}. Vacío con precio es fijo; sin precio, a consultar.`,
    'fijo',
  ],
  precio: ['Pesos colombianos sin centavos. Vacío si es a consultar.', '18000'],
  unidad: [`Opcional: ${OPTIONS.unidad!.join(', ')}. Vacía es unidad.`, 'unidad'],
  disponibilidad: [
    `Opcional: ${OPTIONS.disponibilidad!.join(', ')}. No escribas cantidades. Vacía es a confirmar.`,
    'disponible',
  ],
};

/** Con `;` y marca UTF-8: así Excel en español separa las columnas y muestra las tildes. */
export const csvTemplate = () => Buffer.from(`\ufeff${IMPORT_COLUMNS.join(';')}\r\n`);

const escape = (text: string) => text.replace(/[&<>"]/g, (char) => `&#${char.charCodeAt(0)};`);
const letter = (index: number) => String.fromCharCode(65 + index);
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const OFFICE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PACKAGE = 'http://schemas.openxmlformats.org/package/2006';

/** Estilos: 0 normal, 1 encabezado, 2 texto (conserva los ceros de un código). */
const rowsXml = (rows: string[][], bold: number[]) =>
  `<sheetData>${rows
    .map(
      (cells, row) =>
        `<row r="${row + 1}">${cells
          .map(
            (text, column) =>
              `<c r="${letter(column)}${row + 1}" t="inlineStr" s="${bold.includes(row) ? 1 : 0}"><is><t xml:space="preserve">${escape(text)}</t></is></c>`,
          )
          .join('')}</row>`,
    )
    .join('')}</sheetData>`;

/** Hoja «Productos» para llenar y hoja «Instrucciones» con las categorías vigentes. */
export function xlsxTemplate(categories: string[]): Buffer {
  const help = [
    ['Columna', 'Qué escribir', 'Ejemplo'],
    ...IMPORT_COLUMNS.map((column) => [column, ...HELP[column]]),
    ['', '', ''],
    ['Categorías', '', ''],
    ...categories.map((name) => [name]),
  ];
  const firstCategory = help.length - categories.length + 1;
  const lists = IMPORT_COLUMNS.flatMap((column, index) => {
    const source =
      column === 'categoria'
        ? `Instrucciones!$A$${firstCategory}:$A$${help.length}`
        : OPTIONS[column] && `"${OPTIONS[column].join(',')}"`;
    if (!source) return [];
    const range = `${letter(index)}2:${letter(index)}2001`;
    return `<dataValidation type="list" allowBlank="1" showErrorMessage="1" sqref="${range}"><formula1>${escape(source)}</formula1></dataValidation>`;
  });
  const sheet = (body: string) => strToU8(`${XML}<worksheet xmlns="${MAIN}">${body}</worksheet>`);
  const type = (part: string, kind: string) =>
    `<Override PartName="/xl/${part}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.${kind}+xml"/>`;
  const relation = (id: string, kind: string, target: string) =>
    `<Relationship Id="${id}" Type="${OFFICE}/${kind}" Target="${target}"/>`;
  const relations = (...items: string[]) =>
    strToU8(
      `${XML}<Relationships xmlns="${PACKAGE}/relationships">${items.join('')}</Relationships>`,
    );
  return Buffer.from(
    zipSync(
      {
        '[Content_Types].xml': strToU8(
          `${XML}<Types xmlns="${PACKAGE}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>${type('workbook', 'sheet.main')}${type('styles', 'styles')}${type('worksheets/sheet1', 'worksheet')}${type('worksheets/sheet2', 'worksheet')}</Types>`,
        ),
        '_rels/.rels': relations(relation('rId1', 'officeDocument', 'xl/workbook.xml')),
        'xl/workbook.xml': strToU8(
          `${XML}<workbook xmlns="${MAIN}" xmlns:r="${OFFICE}"><sheets><sheet name="Productos" sheetId="1" r:id="rId1"/><sheet name="Instrucciones" sheetId="2" r:id="rId2"/></sheets></workbook>`,
        ),
        'xl/_rels/workbook.xml.rels': relations(
          relation('rId1', 'worksheet', 'worksheets/sheet1.xml'),
          relation('rId2', 'worksheet', 'worksheets/sheet2.xml'),
          relation('rId3', 'styles', 'styles.xml'),
        ),
        'xl/styles.xml': strToU8(
          `${XML}<styleSheet xmlns="${MAIN}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="3"><xf xfId="0"/><xf fontId="1" xfId="0" applyFont="1"/><xf numFmtId="49" xfId="0" applyNumberFormat="1"/></cellXfs></styleSheet>`,
        ),
        'xl/worksheets/sheet1.xml': sheet(
          `<cols><col min="1" max="1" width="16" style="2" customWidth="1"/><col min="2" max="4" width="34" customWidth="1"/><col min="5" max="10" width="18" customWidth="1"/></cols>${rowsXml([[...IMPORT_COLUMNS]], [0])}<dataValidations count="${lists.length}">${lists.join('')}</dataValidations>`,
        ),
        'xl/worksheets/sheet2.xml': sheet(
          `<cols><col min="1" max="1" width="38" customWidth="1"/><col min="2" max="2" width="100" customWidth="1"/><col min="3" max="3" width="34" customWidth="1"/></cols>${rowsXml(help, [0, firstCategory - 2])}`,
        ),
      },
      { mtime: new Date(2026, 0, 1) },
    ),
  );
}
