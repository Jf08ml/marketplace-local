import { IMAGE_TYPES as API_TYPES, MAX_IMAGE_BYTES as API_MAX } from '@marketplace/contracts';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { IMAGE_TYPES, imageProblem, MAX_IMAGE_BYTES, uploadImage } from './upload-image';

const file = new File(['contenido'], 'logo.png', { type: 'image/png' });
const STORAGE = 'https://s3.example.test/subida';

/** Responde en orden y guarda las llamadas. */
function respond(...responses: [number, unknown?][]) {
  const fetchMock = vi.fn<typeof fetch>(() => {
    const [status, body] = responses.shift()!;
    return Promise.resolve(
      new Response(body === undefined ? null : JSON.stringify(body), { status }),
    );
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}
const upload = () => uploadImage('org', 'BUSINESS_LOGO', file, () => Promise.resolve());

afterEach(() => vi.unstubAllGlobals());

describe('imageProblem', () => {
  it('usa los mismos límites que la API', () => {
    expect(IMAGE_TYPES).toEqual(API_TYPES);
    expect(MAX_IMAGE_BYTES).toBe(API_MAX);
  });

  it('avisa antes de subir', () => {
    expect(imageProblem(file)).toBeNull();
    expect(imageProblem({ type: 'image/heic', size: 10 })).toMatch(/JPG/);
    expect(imageProblem({ type: 'image/png', size: MAX_IMAGE_BYTES + 1 })).toMatch(/10 MB/);
    expect(imageProblem({ type: 'image/png', size: 0 })).not.toBeNull();
  });
});

describe('uploadImage', () => {
  it('sube al almacenamiento, avisa y espera a que esté lista', async () => {
    const calls = respond(
      [201, { id: 'm1', url: STORAGE }],
      [200],
      [200, { id: 'm1', status: 'PROCESSING' }],
      [200, { id: 'm1', status: 'PROCESSING' }],
      [200, { id: 'm1', status: 'READY' }],
    );
    expect(await upload()).toEqual({ ok: true, data: { id: 'm1', status: 'READY' } });
    expect(calls.mock.calls.map(([url]) => url)).toEqual([
      '/api/v1/orgs/org/media/uploads',
      STORAGE,
      '/api/v1/orgs/org/media/m1/complete',
      '/api/v1/orgs/org/media/m1',
      '/api/v1/orgs/org/media/m1',
    ]);
    expect(calls.mock.calls[1]![1]).toMatchObject({ method: 'PUT', body: file });
  });

  it('explica cada fallo', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    respond([503, { detail: 'Todavía no.' }]);
    expect(await upload()).toMatchObject({ problem: { detail: 'Todavía no.' } });
    respond([201, { id: 'm1', url: STORAGE }], [403]);
    expect(await upload()).toMatchObject({
      problem: { detail: expect.stringContaining('No pudimos subir') as string },
    });
    respond([201, { id: 'm1', url: STORAGE }], [200], [200, { id: 'm1', status: 'REJECTED' }]);
    expect(await upload()).toMatchObject({
      problem: { detail: expect.stringContaining('Prueba con otra') as string },
    });
  });
});
