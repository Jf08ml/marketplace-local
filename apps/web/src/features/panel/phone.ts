/**
 * Pasa a formato internacional lo que se escribe en Colombia: «300 123 4567» queda «+573001234567».
 * Lo que no reconoce sale sin espacios, para que la API lo rechace en vez de adivinar.
 */
export function toInternationalPhone(value: string): string {
  const compact = value.replace(/[\s().-]/g, '');
  if (/^[36]\d{9}$/.test(compact)) return `+57${compact}`;
  if (/^57[36]\d{9}$/.test(compact)) return `+${compact}`;
  return compact;
}
