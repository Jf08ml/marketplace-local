import { describe, expect, it } from 'vitest';
import { describePrice, parsePrice } from './price';

describe('parsePrice', () => {
  it.each([
    ['85.000', 85_000],
    ['85000', 85_000],
    ['$ 85.000', 85_000],
    ['1.250.000', 1_250_000],
    ['0', 0],
  ])('%s es %d', (typed, expected) => expect(parsePrice(typed)).toBe(expected));

  it.each(['', '85.5', '85,000', '8.50.000', '-5', '85 mil', '85.000,50'])(
    '«%s» es ambiguo o inválido',
    (typed) => expect(parsePrice(typed)).toBeNull(),
  );
});

describe('describePrice', () => {
  it.each([
    ['FIXED', 9_500, '$ 9.500'],
    ['FROM', 1_250_000, 'Desde $ 1.250.000'],
    ['HOURLY', 40_000, '$ 40.000 por hora'],
    ['ON_REQUEST', null, 'A consultar'],
    ['QUOTE', null, 'Según cotización'],
  ] as const)('%s', (priceType, priceAmount, expected) =>
    expect(describePrice({ priceType, priceAmount })).toBe(expected),
  );
});
