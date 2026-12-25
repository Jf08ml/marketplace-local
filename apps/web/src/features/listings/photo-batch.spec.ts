import { MAX_BATCH_PHOTOS, MAX_LISTING_IMAGES, type PhotoMatches } from '@marketplace/contracts';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MAX_BATCH, MAX_PHOTOS, planBatch, uploadGroup } from './photo-batch';

const photo = (name: string) => new File(['x'], name, { type: 'image/jpeg' });
const listing = (id: string, photos = 0) => ({
  id,
  title: `Título ${id}`,
  externalRef: id,
  photos,
});
const to = (
  listingId: string | null,
  position = 1,
  problem: 'AMBIGUOUS' | 'NOT_FOUND' | null = null,
) => ({
  name: '',
  listingId,
  position,
  problem,
});
const names = (files: File[]) => files.map(({ name }) => name);

it('usa los límites de la API', () => {
  expect([MAX_PHOTOS, MAX_BATCH]).toEqual([MAX_LISTING_IMAGES, MAX_BATCH_PHOTOS]);
});

describe('repartir', () => {
  it('ordena por número y explica cada archivo que no sube', () => {
    const files = ['a-10.jpg', 'a-2.jpg', 'a.jpg', 'nada.jpg', 'dos.jpg', 'b.jpg'].map(photo);
    const matches: PhotoMatches = {
      files: [
        to('a', 10),
        to('a', 2),
        to('a'),
        to(null, 1, 'NOT_FOUND'),
        to(null, 1, 'AMBIGUOUS'),
        to('b'),
      ],
      listings: [listing('a'), listing('b', 3)],
    };
    const plan = planBatch(files, matches, false);
    expect(plan.groups.map((group) => names(group.files))).toEqual([
      ['a.jpg', 'a-2.jpg', 'a-10.jpg'],
    ]);
    expect(plan.withPhotos).toBe(1);
    expect(plan.leftOut.map(({ name }) => name)).toEqual(['nada.jpg', 'dos.jpg', 'b.jpg']);
    expect(plan.leftOut[2]!.reason).toContain('ya tiene fotos');
    const all = planBatch(files, matches, true);
    expect(all.groups).toHaveLength(2);
    expect(all.leftOut).toHaveLength(2);
  });

  it('nunca pasa de ocho, contando las que ya tiene', () => {
    const files = Array.from({ length: 9 }, (_, index) => photo(`a-${index + 1}.jpg`));
    const matches = (photos: number): PhotoMatches => ({
      files: files.map((_, index) => to('a', index + 1)),
      listings: [listing('a', photos)],
    });
    for (const [photos, free] of [
      [0, 8],
      [6, 2],
      [8, 0],
    ] as const) {
      const plan = planBatch(files, matches(photos), true);
      expect(plan.groups.flatMap((group) => group.files)).toHaveLength(free);
      expect(plan.leftOut).toHaveLength(9 - free);
    }
  });
});

describe('subir', () => {
  afterEach(() => vi.unstubAllGlobals());
  /** `fail`: respuesta al pedir la subida de ese archivo. */
  function server(fail: Record<string, number> = {}, saveStatus = 200) {
    const saved: string[][] = [];
    vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
      const reply = (body: object, status = 200) => new Response(JSON.stringify(body), { status });
      if (url.endsWith('/uploads')) {
        const { filename } = JSON.parse(init.body as string);
        if (fail[filename]) return reply({ detail: 'Falló.' }, fail[filename]);
        return reply({ id: `media-${filename}`, url: 'https://almacen.test/x' }, 201);
      }
      if (url.endsWith('/complete')) return reply({ id: url.split('/').at(-2), status: 'READY' });
      if (url.endsWith('/images')) {
        if (saveStatus === 200) saved.push(JSON.parse(init.body as string).mediaIds);
        return reply({ detail: 'No se guardó.' }, saveStatus);
      }
      if (url.includes('/listings/')) return reply({ images: [{ mediaId: 'anterior' }] });
      return new Response(null, { status: 200 });
    });
    return saved;
  }
  const group = { listing: listing('a', 1), files: ['1.jpg', '2.jpg', '3.jpg'].map(photo) };
  const run = (stopped = () => false) => uploadGroup('org', group, () => undefined, stopped);

  it('agrega al final y conserva las que ya había', async () => {
    const saved = server();
    expect(await run()).toEqual({ pending: [], message: null, stop: false });
    expect(saved).toEqual([['anterior', 'media-1.jpg', 'media-2.jpg', 'media-3.jpg']]);
  });

  it('si una falla guarda las demás y la deja pendiente', async () => {
    const saved = server({ '2.jpg': 400 });
    const { pending, message, stop } = await run();
    expect([names(pending), message, stop]).toEqual([['2.jpg'], '2.jpg: Falló.', false]);
    expect(saved).toEqual([['anterior', 'media-1.jpg', 'media-3.jpg']]);
  });

  it.each([401, 403, 429, 503])('con un %i se detiene y guarda lo que alcanzó', async (status) => {
    const saved = server({ '2.jpg': status });
    const { pending, stop } = await run();
    expect([names(pending), stop]).toEqual([['2.jpg', '3.jpg'], true]);
    expect(saved).toEqual([['anterior', 'media-1.jpg']]);
  });

  it('si no se pudo guardar, todas siguen pendientes', async () => {
    server({}, 409);
    expect(await run()).toEqual({ pending: group.files, message: 'No se guardó.', stop: false });
  });

  it('al detenerlo no pide más subidas', async () => {
    const saved = server();
    let checks = 0;
    expect(names((await run(() => ++checks > 1)).pending)).toEqual(['2.jpg', '3.jpg']);
    expect(saved).toEqual([['anterior', 'media-1.jpg']]);
  });
});
