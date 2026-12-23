import { describe, expect, it } from 'vitest';
import { groupByZone, parseKilometers, toCoverage, toCoverageDraft } from './coverage';

const barrio = (id: string, name: string, zone: string | null) => ({ id, name, slug: id, zone });

describe('cobertura', () => {
  it('va y vuelve sin cambios', () => {
    for (const coverage of [
      { type: 'CITY' as const, cityId: 'c' },
      { type: 'NEIGHBORHOOD' as const, cityId: 'c', neighborhoodIds: ['a', 'b'] },
      {
        type: 'RADIUS' as const,
        cityId: 'c',
        center: { latitude: 2.9, longitude: -75.2 },
        radiusM: 2500,
      },
    ]) {
      expect(toCoverage(toCoverageDraft(coverage, 'otra'))).toEqual(coverage);
    }
  });

  it('al dejar el radio no envía el punto', () => {
    const draft = toCoverageDraft(
      { type: 'RADIUS', cityId: 'c', center: { latitude: 2.9, longitude: -75.2 }, radiusM: 5000 },
      'c',
    );
    expect(toCoverage({ ...draft, type: 'CITY' })).toEqual({ type: 'CITY', cityId: 'c' });
  });

  it.each([
    ['2,5', 2500],
    ['3', 3000],
    ['', null],
    ['cinco', null],
    ['-1', null],
  ])('%s km', (text, meters) => expect(parseKilometers(text)).toBe(meters));

  it('agrupa por comuna en orden y busca sin tildes', () => {
    const list = [
      barrio('1', 'Cándido', 'Comuna 10'),
      barrio('2', 'Altico', 'Comuna 4'),
      barrio('3', 'Vereda', null),
    ];
    expect(groupByZone(list, '').map(({ zone }) => zone)).toEqual([
      'Comuna 4',
      'Comuna 10',
      'Otros',
    ]);
    expect(groupByZone(list, 'candido')).toEqual([{ zone: 'Comuna 10', items: [list[0]] }]);
  });
});
