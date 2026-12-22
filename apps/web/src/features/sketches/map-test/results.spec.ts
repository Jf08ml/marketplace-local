import { describe, expect, it } from 'vitest';
import { summarize, toMarkdown, type TestPoint } from './results';

function point(overrides: Partial<TestPoint> = {}): TestPoint {
  return {
    id: crypto.randomUUID(),
    name: 'Lugar',
    kind: 'negocio',
    reference: '',
    streets: 'si',
    located: 'si',
    notes: '',
    position: { latitude: 2.93, longitude: -75.28 },
    ...overrides,
  };
}

describe('resumen de la prueba de mapa', () => {
  it('no da veredicto mientras falten puntos o respuestas', () => {
    expect(summarize(Array.from({ length: 19 }, () => point())).passed).toBeNull();
    const incomplete = Array.from({ length: 20 }, () => point());
    incomplete[3] = point({ located: null });
    expect(summarize(incomplete).passed).toBeNull();
  });

  it('aprueba con 16 de 20 en cada criterio', () => {
    const points = Array.from({ length: 20 }, (_, i) =>
      point({ streets: i < 16 ? 'si' : 'no', located: i < 16 ? 'si' : 'no' }),
    );
    expect(summarize(points).passed).toBe(true);
  });

  it('no aprueba si un criterio queda en 15', () => {
    const points = Array.from({ length: 20 }, (_, i) =>
      point({ streets: 'si', located: i < 15 ? 'si' : 'no' }),
    );
    expect(summarize(points).passed).toBe(false);
  });

  it('cuenta los puntos por tipo', () => {
    const summary = summarize([point(), point({ kind: 'barrio' }), point({ kind: 'lugar' })]);
    expect(summary.byKind).toEqual({ negocio: 1, barrio: 1, lugar: 1 });
  });

  it('exporta una tabla sin coordenadas y escapa las barras', () => {
    const markdown = toMarkdown([point({ name: 'Uno | Dos', notes: 'línea\nnueva' })]);
    expect(markdown).toContain('Uno \\| Dos');
    expect(markdown).toContain('línea nueva');
    expect(markdown).not.toMatch(/2\.93|-75\.28/);
  });
});
