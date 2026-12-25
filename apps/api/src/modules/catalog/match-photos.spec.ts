import { describe, expect, it } from 'vitest';
import { matchPhotos } from './match-photos.js';

const listing = (id: string, externalRef: string | null, title = `Producto ${id}`) => ({
  id,
  externalRef,
  title,
});
const LISTINGS = [
  listing('a', 'A100'),
  listing('barra', 'AB/12'),
  listing('tub', 'TUB'),
  listing('tub12', 'TUB-12'),
  listing('ceros', '00123'),
  listing('titulo', null, 'Aspa plástica 18"'),
  listing('igual1', null, 'Codo PVC'),
  listing('igual2', null, 'Codo PVC'),
  listing('p1', 'X 1'),
  listing('p2', 'X-1'),
];
const match = (name: string) => {
  const [found] = matchPhotos([name], LISTINGS);
  return [found!.listingId ?? found!.problem, found!.position];
};

describe('fotos por nombre de archivo', () => {
  it.each([
    ['A100.jpg', 'a', 1],
    ['a100.JPG', 'a', 1],
    ['A100-2.jpg', 'a', 2],
    ['A100_03.png', 'a', 3],
    ['A100 (2).webp', 'a', 2],
    ['A100(4).webp', 'a', 4],
    ['AB-12.jpg', 'barra', 1],
    ['00123.jpg', 'ceros', 1],
    ['aspa plastica 18.jpg', 'titulo', 1],
    ['Aspa pla\u0301stica 18" (2).jpg', 'titulo', 2],
    ['A100', 'a', 1],
  ])('«%s»', (name, id, position) => expect(match(name)).toEqual([id, position]));

  it('un código que termina en número manda sobre «otra foto»', () => {
    expect(match('TUB-12.jpg')).toEqual(['tub12', 1]);
    expect(match('TUB-12-2.jpg')).toEqual(['tub12', 2]);
    expect(match('TUB-3.jpg')).toEqual(['tub', 3]);
  });

  it('el código exacto resuelve los que solo cambian en un símbolo', () => {
    expect(match('X-1.jpg')).toEqual(['p2', 1]);
    expect(match('X_1.jpg')).toEqual(['AMBIGUOUS', 1]);
  });

  it.each(['123.jpg', 'A1000.jpg', 'IMG-20261224-WA0001.jpg', '.jpg', '(2).jpg', '---.png'])(
    'no adivina «%s»',
    (name) => expect(match(name)[0]).toBe('NOT_FOUND'),
  );

  it('si dos publicaciones tienen ese nombre no elige', () => {
    expect(match('codo pvc.jpg')[0]).toBe('AMBIGUOUS');
  });
});
