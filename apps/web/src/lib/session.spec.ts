import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
const cookieHeader = vi.hoisted(() => ({ value: 'session=abc' }));
vi.mock('next/headers', () => ({ cookies: async () => ({ toString: () => cookieHeader.value }) }));

const { getSession } = await import('./session');

const me = {
  id: '1',
  email: 'a@example.test',
  fullName: 'A',
  platformAdmin: false,
  twoFactor: { enabled: false, verified: false },
};

beforeEach(() => {
  cookieHeader.value = 'session=abc';
  process.env.API_INTERNAL_URL = 'http://api.test';
});
afterEach(() => vi.unstubAllGlobals());

const respond = (status: number, body: unknown = {}) =>
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(JSON.stringify(body), { status })),
  );

describe('getSession', () => {
  it('sin cookie no consulta la API', async () => {
    cookieHeader.value = '';
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    expect(await getSession()).toEqual({ status: 'signed-out' });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('devuelve la cuenta con una sesión válida y reenvía la cookie', async () => {
    respond(200, me);
    expect(await getSession()).toEqual({ status: 'signed-in', me });
    const [url, init] = vi.mocked(fetch).mock.calls[0]!;
    expect(url).toBe('http://api.test/api/auth/me');
    expect((init as RequestInit).headers).toEqual({ cookie: 'session=abc' });
  });

  it.each([401, 403])('trata %i como sesión cerrada, no como fallo', async (status) => {
    respond(status);
    expect(await getSession()).toEqual({ status: 'signed-out' });
  });

  it.each([500, 502, 503])('trata %i como API no disponible', async (status) => {
    respond(status);
    expect(await getSession()).toEqual({ status: 'unavailable' });
  });

  it('trata un error de red como API no disponible', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Promise.reject(new TypeError('fetch failed'))),
    );
    expect(await getSession()).toEqual({ status: 'unavailable' });
  });

  it('trata una respuesta ilegible como API no disponible', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('<html>', { status: 200 })),
    );
    expect(await getSession()).toEqual({ status: 'unavailable' });
  });
});
