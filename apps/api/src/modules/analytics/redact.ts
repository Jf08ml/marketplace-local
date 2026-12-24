const EMAIL = /[^\s@]+@[^\s@]+/g;
/**
 * Siete cifras o más, aunque lleven espacios, puntos, guiones o paréntesis: teléfono o cédula. No
 * empieza dentro de una palabra, para conservar referencias como «BLST4655».
 */
const LONG_NUMBER = /(?<![a-z0-9])\+?\(?\d(?:[\s().-]*\d){6,}/gi;

/**
 * Quita correos y números largos de lo que alguien buscó. Ante la duda, quita: perder una
 * referencia de siete cifras cuesta menos que guardar el teléfono de una persona.
 */
export function redact(value: string): { text: string | null; removed: boolean } {
  const clean = value.replace(EMAIL, ' ').replace(LONG_NUMBER, ' ');
  return { text: clean.replace(/\s+/g, ' ').trim() || null, removed: clean !== value };
}
