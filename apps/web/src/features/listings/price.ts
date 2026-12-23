import type { ListingSummary } from '@marketplace/contracts';

/** «85.000», «85000» y «$ 85.000» son 85000. `null` si es ambiguo, como «85.5» o «85,000». */
export function parsePrice(typed: string): number | null {
  const text = typed.replace(/^\s*\$/, '').trim();
  if (!/^(\d+|\d{1,3}(\.\d{3})+)$/.test(text)) return null;
  return Number(text.replaceAll('.', ''));
}

/** Agrupa siempre con punto: Intl deja sin separar los de cuatro cifras en español. */
export const formatPesos = (amount: number) =>
  `$ ${String(amount).replace(/\B(?=(\d{3})+$)/g, '.')}`;

export const describeVisitFee = (amount: number) => (amount === 0 ? 'Gratis' : formatPesos(amount));

const date = new Intl.DateTimeFormat('es-CO', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'America/Bogota',
});
export const formatDate = (instant: string) => date.format(new Date(instant));

export function describePrice({
  priceType,
  priceAmount,
}: Pick<ListingSummary, 'priceType' | 'priceAmount'>): string {
  if (priceAmount === null) return priceType === 'QUOTE' ? 'Según cotización' : 'A consultar';
  const amount = formatPesos(priceAmount);
  if (priceType === 'FROM') return `Desde ${amount}`;
  return priceType === 'HOURLY' ? `${amount} por hora` : amount;
}
