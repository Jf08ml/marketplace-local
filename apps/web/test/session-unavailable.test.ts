import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startNext } from './next-server';

// La API apunta a un puerto sin servicio: simula que no responde.
let server: Awaited<ReturnType<typeof startNext>>;

beforeAll(async () => {
  server = await startNext({ API_INTERNAL_URL: 'http://127.0.0.1:9' });
});
afterAll(() => server?.stop());

describe('API no disponible', () => {
  it.each([
    '/cuenta',
    '/admin/segundo-factor',
    '/panel',
    '/panel/nueva',
    '/panel/x',
    '/panel/x/equipo',
    '/panel/x/negocios',
    '/panel/x/negocios/y',
  ])('%s muestra un aviso con reintento y no envía a iniciar sesión', async (path) => {
    const response = await fetch(server.base + path, {
      headers: { cookie: 'session=AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' },
      redirect: 'manual',
    });
    const body = await response.text();
    expect(response.status).toBe(200);
    expect(body).toContain('No pudimos cargar tu cuenta');
    expect(body).toContain('Reintentar');
    expect(body).not.toContain('Datos de acceso');
  });

  it('sin cookie sigue enviando a iniciar sesión', async () => {
    const response = await fetch(`${server.base}/cuenta`, { redirect: 'manual' });
    expect([303, 307, 308]).toContain(response.status);
    expect(response.headers.get('location')).toContain('/ingresar');
  });
});
