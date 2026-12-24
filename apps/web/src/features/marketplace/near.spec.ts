import { SEARCH_RADII_KM, searchNearbySchema } from '@marketplace/contracts';
import { describe, expect, it } from 'vitest';
import {
  describeDistance,
  isInCity,
  nextRadius,
  RADII_KM,
  readNear,
  readPosition,
  writePosition,
} from './near';

const neighborhoods = [{ id: '1', name: 'Altico', slug: 'altico', zone: null }];
const POINT = { latitude: 2.927, longitude: -75.289 };

describe('ubicación en la cookie', () => {
  it('se redondea a unos 100 m', () => {
    const text = writePosition({ latitude: 2.92735123, longitude: -75.28942987 });
    expect(text).toBe('2.927_-75.289');
    expect(readPosition(text)).toEqual(POINT);
  });

  it.each([undefined, '', '2.92735_-75.28942', '48.850_2.350', '2.927', 'a_b', '2.927_-75.289;x'])(
    'ignora «%s»',
    (text) => expect(readPosition(text)).toBeNull(),
  );

  it('distingue si está en la ciudad', () => {
    expect(isInCity({ latitude: 2.99, longitude: -75.3 }, POINT)).toBe(true);
    // Bogotá.
    expect(isInCity({ latitude: 4.65, longitude: -74.08 }, POINT)).toBe(false);
  });
});

describe('cercanía en la dirección', () => {
  it('sin elegir o con un barrio que no existe no hay cercanía', () => {
    expect(readNear({}, neighborhoods, POINT)).toBeNull();
    expect(readNear({ cerca: 'otro' }, neighborhoods, POINT)).toBeNull();
  });

  it('avisa si pide la ubicación y ya no está', () => {
    expect(readNear({ cerca: 'aqui' }, neighborhoods, null)).toBe('MISSING');
  });

  it('lo que arma lo acepta la API, y nunca lleva el punto en la dirección', () => {
    for (const cerca of ['aqui', 'altico']) {
      const search = readNear({ cerca, radio: '10', orden: 'distancia' }, neighborhoods, POINT);
      if (!search || search === 'MISSING') throw new Error('Debía haber cercanía.');
      const { near, radiusKm, order } = search;
      const body = { q: 'aspa', city: 'neiva', maxPrice: '20000', near, radiusKm, order };
      expect(searchNearbySchema.parse(body)).toMatchObject({
        near,
        radiusKm: 10,
        maxPrice: 20_000,
      });
      expect(search.params.map(({ name, value }) => [name, value])).toEqual([
        ['cerca', cerca],
        ['radio', '10'],
        ['orden', 'distancia'],
      ]);
    }
  });

  it('un radio desconocido vuelve a 5 km y no se escribe', () => {
    expect(readNear({ cerca: 'altico', radio: '999' }, neighborhoods, null)).toMatchObject({
      radiusKm: 5,
      params: [{ name: 'cerca', value: 'altico' }],
    });
  });

  it('ofrece los radios de la API', () => {
    expect(RADII_KM).toEqual(SEARCH_RADII_KM);
    expect([nextRadius(5), nextRadius(20)]).toEqual([10, undefined]);
  });
});

it.each([
  [300, false, 'a 300 m'],
  [1200, false, 'a 1,2 km'],
  [100, true, 'a menos de 1 km'],
  [2300, true, 'a unos 2 km'],
])('%i m', (meters, approximate, text) => expect(describeDistance(meters, approximate)).toBe(text));
