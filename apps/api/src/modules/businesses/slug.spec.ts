import { describe, expect, it } from 'vitest';
import { businessSlug, slugify } from './slug.js';

describe('identificador web del negocio', () => {
  it.each([
    ['Ferretería El Ñandú', 'ferreteria-el-nandu'],
    ['  Refri & Más, S.A.S. ', 'refri-mas-s-a-s'],
    ['¡¡!!', ''],
  ])('%s', (name, expected) => expect(slugify(name)).toBe(expected));

  it('no termina en guion al recortar', () => {
    expect(slugify(`${'a'.repeat(59)} bcd`)).toBe('a'.repeat(59));
  });

  it('siempre es válido, aunque el nombre no tenga letras latinas', () => {
    expect(businessSlug('电器', 0)).toMatch(/^negocio-[0-9a-f]{6}$/);
    expect(businessSlug('Uno', 1)).toMatch(/^uno-[0-9a-f]{6}$/);
  });
});
