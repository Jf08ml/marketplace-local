import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startNext } from './next-server';

const ROUTES = [
  '/bocetos',
  '/bocetos/buscar?q=tubo',
  '/bocetos/publicacion/p1',
  '/bocetos/publicacion/s1',
  '/bocetos/cotizacion',
  '/bocetos/cotizacion/respuestas',
  '/bocetos/panel',
  '/bocetos/panel/nueva',
  '/bocetos/panel/importar',
  '/bocetos/prueba-mapa',
];

// Textos que solo existen en los datos ficticios de los bocetos.
const MARKERS = [
  'El Ejemplo',
  'Muestra',
  'Ficticia',
  'PVC',
  'Boceto con datos',
  'Prueba de Mapbox',
];

/** Formas de pedir una ruta: documento, navegación interna (RSC) y precarga. */
const VARIANTS: {
  name: string;
  path: (route: string) => string;
  headers: Record<string, string>;
}[] = [
  { name: 'documento', path: (route) => route, headers: {} },
  { name: 'RSC', path: (route) => route, headers: { RSC: '1' } },
  { name: 'precarga', path: (route) => route, headers: { RSC: '1', 'Next-Router-Prefetch': '1' } },
  {
    name: 'segmento',
    path: (route) => route,
    headers: { RSC: '1', 'Next-Router-Prefetch': '1', 'Next-Router-Segment-Prefetch': '/_tree' },
  },
  {
    name: 'archivo .rsc',
    path: (route) => route.replace(/(\?|$)/, '.rsc$1'),
    headers: {},
  },
];

async function get(base: string, path: string, headers: Record<string, string> = {}) {
  const response = await fetch(base + path, { headers, redirect: 'follow' });
  return { status: response.status, body: await response.text() };
}

describe.each([
  { hide: 'true', label: 'HIDE_SKETCHES=true' },
  { hide: 'false', label: 'HIDE_SKETCHES=false' },
])('$label', ({ hide }) => {
  let server: Awaited<ReturnType<typeof startNext>>;

  beforeAll(async () => {
    server = await startNext({ HIDE_SKETCHES: hide, API_INTERNAL_URL: 'http://127.0.0.1:9' });
  });
  afterAll(() => server?.stop());

  if (hide === 'true') {
    it.each(ROUTES.flatMap((route) => VARIANTS.map((variant) => [route, variant.name] as const)))(
      'oculta %s (%s) sin filtrar contenido',
      async (route, variantName) => {
        const variant = VARIANTS.find((item) => item.name === variantName)!;
        const { status, body } = await get(server.base, variant.path(route), variant.headers);
        expect(status).toBe(404);
        for (const marker of MARKERS) expect(body).not.toContain(marker);
      },
    );

    it('la portada no enlaza a los bocetos', async () => {
      const { body } = await get(server.base, '/');
      expect(body).not.toContain('href="/bocetos"');
    });
  } else {
    it.each(ROUTES)('muestra %s', async (route) => {
      const { status, body } = await get(server.base, route);
      expect(status).toBe(200);
      expect(body).toContain('Boceto con datos de ejemplo');
    });

    it.each(ROUTES)('permite la navegación interna a %s', async (route) => {
      const { status } = await get(server.base, route, { RSC: '1' });
      expect(status).toBe(200);
    });

    it('la portada enlaza a los bocetos', async () => {
      const { body } = await get(server.base, '/');
      expect(body).toContain('href="/bocetos"');
    });
  }
});
