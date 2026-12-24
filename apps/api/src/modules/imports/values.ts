import {
  MAX_PRICE,
  type AVAILABILITIES,
  type PRICE_TYPES,
  type PRODUCT_UNITS,
} from '@marketplace/contracts';
import { plain } from './columns.js';
import type { Cell } from './table.js';

type PriceType = (typeof PRICE_TYPES)[number];
type Unit = (typeof PRODUCT_UNITS)[number];
type Availability = (typeof AVAILABILITIES)[number];

/** Textos aceptados. El primero de cada valor es el de la plantilla. */
export const PRICE_TYPE_TEXTS: Record<PriceType, string[]> = {
  FIXED: ['fijo', 'precio fijo'],
  FROM: ['desde', 'desde un valor'],
  ON_REQUEST: ['a consultar', 'consultar', 'por consultar'],
};
export const UNIT_TEXTS: Record<Unit, string[]> = {
  UNIT: ['unidad', 'unidades', 'und', 'un', 'uni', 'u', 'pieza'],
  METER: ['metro', 'metros', 'mt', 'mts', 'm'],
  KG: ['kilo', 'kilos', 'kg', 'kilogramo', 'kilogramos'],
  BOX: ['caja', 'cajas', 'cj'],
  PACK: ['paquete', 'paquetes', 'paq', 'pack'],
  OTHER: ['otra', 'otro'],
};
export const AVAILABILITY_TEXTS: Record<Availability, string[]> = {
  IN_STOCK: ['disponible', 'en stock', 'si'],
  ON_REQUEST: ['por encargo', 'bajo pedido'],
  OUT_OF_STOCK: ['agotado', 'no disponible', 'no'],
  UNKNOWN: ['a confirmar', 'sin informar', 'por confirmar'],
};

export function choose<T extends string>(texts: Record<T, string[]>, text: string): T | null {
  const value = plain(text);
  return (Object.keys(texts) as T[]).find((key) => texts[key].includes(value)) ?? null;
}

const AMBIGUOUS = 'No es claro. Escribe pesos sin centavos, por ejemplo 85000 o 85.000.';

/** Pesos enteros, o el motivo por el que no se puede leer. */
export function parsePrice({ text, numeric }: Cell): number | string {
  let amount: number;
  if (numeric) {
    amount = Number(text);
    // Una fórmula puede dejar 84999,9999999.
    if (Math.abs(amount - Math.round(amount)) < 1e-6) amount = Math.round(amount);
  } else {
    const value = text
      .replace(/\s/g, '')
      .replace(/^(\$|cop)+/i, '')
      .replace(/(cop|pesos)$/i, '');
    // `,00` y `.00` solo son centavos si no se confunden con miles.
    const match =
      /^(\d+)(?:[.,]0{1,2})?$/.exec(value) ??
      /^(\d{1,3}(?:\.\d{3})+)(?:,0{1,2})?$/.exec(value) ??
      /^(\d{1,3}(?:,\d{3})+)(?:\.0{1,2})?$/.exec(value);
    if (!match) return AMBIGUOUS;
    amount = Number(match[1]!.replace(/[.,]/g, ''));
  }
  if (!Number.isInteger(amount)) return AMBIGUOUS;
  if (amount < 1) return 'Debe ser mayor que cero. Si no quieres mostrarlo, déjalo vacío.';
  if (amount > MAX_PRICE) return 'Es demasiado alto.';
  return amount;
}
