import {
  MAX_PRICE,
  MAX_SEARCH_LENGTH as API_MAX,
  searchListingsSchema,
} from '@marketplace/contracts';
import { describe, expect, it } from 'vitest';
import {
  distinctNames,
  MAX_SEARCH_LENGTH,
  readPrice,
  readSearch,
  searchPath,
  suggestCategories,
} from './search-filters';

const catalogs = {
  city: { id: '1', name: 'Neiva', slug: 'neiva', department: 'Huila', isActive: true },
  categories: [
    { id: '2', parentId: null, name: 'Pintura', slug: 'pintura', allowedListingTypes: [] },
  ],
  neighborhoods: [{ id: '3', name: 'Altico', slug: 'altico', zone: null }],
};
const read = (params: Record<string, string | string[]>) => readSearch(params, catalogs);
const CURSOR = '1.234567_01900000-0000-7000-8000-000000000001';

describe('precio escrito', () => {
  it.each([
    ['', undefined],
    ['20000', 20_000],
    ['20.000', 20_000],
    ['$ 1.250.000', 1_250_000],
    ['0', 0],
    [`${MAX_PRICE}`, MAX_PRICE],
    [`${MAX_PRICE + 1}`, null],
    ['20.00', null],
    ['20,5', null],
    ['-5', null],
    ['veinte', null],
  ])('«%s»', (text, expected) => expect(readPrice(text)).toBe(expected));
});

it('solo los barrios repetidos llevan su comuna', () => {
  const item = (name: string, zone: string | null) => ({ id: '1', name, slug: 'x', zone });
  expect(
    distinctNames([
      item('Altico', 'Comuna 3'),
      item('El Dorado', 'Comuna 8'),
      item('El Dorado', 'Comuna 9'),
    ]).map(({ name }) => name),
  ).toEqual(['Altico', 'El Dorado (Comuna 8)', 'El Dorado (Comuna 9)']);
});

describe('categorías sugeridas', () => {
  const item = (slug: string, parentId: string | null = null) => ({
    id: slug,
    parentId,
    name: slug,
    slug,
    allowedListingTypes: [],
  });
  const all = [
    item('hogar'),
    item('plomeria', 'hogar'),
    item('ferreteria'),
    item('pintura', 'ferreteria'),
    item('tubos', 'ferreteria'),
    item('vacia'),
  ];
  const full = ['hogar', 'plomeria', 'ferreteria', 'pintura', 'tubos'];
  const suggest = (slugs: string[], chosen?: string) =>
    suggestCategories(all, slugs, chosen).map(({ slug }) => slug);

  it('sin filtro, solo las principales con publicaciones', () => {
    expect(suggest(full)).toEqual(['hogar', 'ferreteria']);
    expect(suggest([])).toEqual([]);
  });

  it('con una elegida, primero ella y su familia', () => {
    expect(suggest(full, 'tubos')).toEqual(['tubos', 'ferreteria', 'pintura', 'hogar']);
    expect(suggest(full, 'hogar')).toEqual(['hogar', 'plomeria', 'ferreteria']);
    expect(suggest(['pintura'], 'tubos')).toEqual(['pintura']);
  });
});

describe('búsqueda desde la dirección', () => {
  it('lo que envía siempre lo acepta la API', () => {
    expect(MAX_SEARCH_LENGTH).toBe(API_MAX);
    const { input, active, priceError } = read({
      q: `  ${'aspa '.repeat(40)}`,
      categoria: 'pintura',
      tipo: 'PRODUCT',
      disponibilidad: 'IN_STOCK',
      barrio: 'altico',
      minimo: '1.000',
      maximo: '20000',
      desde: CURSOR,
    });
    expect(searchListingsSchema.safeParse(input).error).toBeUndefined();
    expect(Object.keys(input)).toHaveLength(9);
    expect(priceError).toBeNull();
    expect(active.map(({ label }) => label)).toEqual([
      'Pintura',
      'Solo productos',
      'Disponible',
      'Altico',
      'Desde $ 1.000',
      'Hasta $ 20.000',
    ]);
  });

  it('ignora lo vacío, lo inventado y lo repetido', () => {
    const { input, active } = read({
      q: ['aspa', 'otra'],
      categoria: '',
      tipo: 'OTRO',
      disponibilidad: 'constructor',
      barrio: 'inventado',
      desde: 'x',
    });
    expect(input).toEqual({ q: 'aspa', city: 'neiva' });
    expect(active).toEqual([]);
  });

  it('avisa de un precio que no se entiende o al revés', () => {
    expect(read({ q: 'a', minimo: 'x' }).priceError).toContain('solo con números');
    expect(read({ q: 'a', minimo: '5', maximo: '4' }).priceError).toContain('mayor que el máximo');
  });

  it('la dirección conserva los filtros y vuelve al principio', () => {
    const { q, active } = read({ q: 'tubo 1/2 & más', barrio: 'altico', desde: CURSOR });
    const url = new URL(searchPath(q, null, active), 'https://ejemplo.test');
    expect(Object.fromEntries(url.searchParams)).toEqual({ q: 'tubo 1/2 & más', barrio: 'altico' });
  });
});
