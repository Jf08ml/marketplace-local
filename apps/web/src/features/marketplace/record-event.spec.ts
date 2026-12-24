import { describe, expect, it } from 'vitest';
import { previousPath, sourceOf } from './record-event';

describe('origen de una visita', () => {
  it.each([
    [null, 'EXTERNAL'],
    ['/', 'OTHER'],
    ['/buscar', 'SEARCH'],
    ['/neiva/pintura', 'CATEGORY'],
    ['/negocio/ferreteria', 'BUSINESS'],
    ['/p/aspa', 'LISTING'],
    ['/legal/fuentes', 'OTHER'],
    ['/panel/abc', 'OTHER'],
    ['/panel/abc/publicaciones', 'OTHER'],
  ])('%s es %s', (path, source) => {
    expect(sourceOf(path)).toBe(source);
  });

  it('solo mira la página anterior si es de este sitio, y sin lo buscado', () => {
    const site = 'https://ejemplo.test';
    expect(previousPath(`${site}/buscar?q=aspa`, site)).toBe('/buscar');
    expect(previousPath('https://otro.test/buscar', site)).toBeNull();
    expect(previousPath('', site)).toBeNull();
  });
});
