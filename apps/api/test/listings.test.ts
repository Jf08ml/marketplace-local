import { randomBytes, randomUUID } from 'node:crypto';
import type { Listing, ListingList, PhotoMatches, Upload } from '@marketplace/contracts';
import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { sql } from 'drizzle-orm';
import sharp from 'sharp';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { DatabaseService } from '../src/database/database.service.js';
import { hashToken } from '../src/modules/auth/index.js';
import { JobRunner } from '../src/modules/jobs/index.js';
import { addMember, createOrganization, createUser, owner } from './isolation/fixtures.js';

interface Person {
  id: string;
  cookie: string;
}

let app: NestExpressApplication;
let base: string;
let db: DatabaseService;
let productCategory: string;
let serviceCategory: string;
let serviceType: string;
let org: string;
let business: string;
let boss: Person;
let employee: Person;

async function member(orgId: string, role: string): Promise<Person> {
  const id = await createUser();
  await addMember(orgId, id, role);
  const token = randomBytes(32).toString('base64url');
  await owner.query(
    "insert into sessions (user_id, token_hash, expires_at) values ($1, $2, now() + interval '1 hour')",
    [id, hashToken(token)],
  );
  return { id, cookie: `session=${token}` };
}
async function acceptedOrganization(): Promise<string> {
  const id = await createOrganization();
  await owner.query('update organizations set owner_accepted_at = now() where id = $1', [id]);
  return id;
}
async function createBusiness(orgId: string, status = 'ACTIVE'): Promise<string> {
  const { rows } = await owner.query(
    `insert into businesses (organization_id, name, slug, status)
     values ($1, 'Negocio', $2, $3) returning id`,
    [orgId, `negocio-${randomBytes(6).toString('hex')}`, status],
  );
  return rows[0].id;
}
async function readyImage(orgId = org, overrides: { status?: string; purpose?: string } = {}) {
  const id = randomUUID();
  await owner.query(
    `insert into media_assets (id, organization_id, owner_user_id, purpose, status, storage_key,
       original_filename, mime_type, size_bytes, variants, visibility)
     values ($1, $2, $3, $4, $5, $6, 'x.jpg', 'image/jpeg', 1, $7, 'PUBLIC')`,
    [
      id,
      orgId,
      boss.id,
      overrides.purpose ?? 'LISTING_IMAGE',
      overrides.status ?? 'READY',
      `uploads/${id}`,
      JSON.stringify({ small: `${id}/s`, medium: `${id}/m`, large: `${id}/l` }),
    ],
  );
  return id;
}

async function api<T = Listing>(who: Person, method: string, path: string, body?: unknown) {
  const response = await fetch(`${base}/api/v1/orgs/${path}`, {
    method,
    headers: {
      'content-type': 'application/json',
      origin: 'http://localhost:3000',
      cookie: who.cookie,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: response.status, json: (await response.json()) as T & { detail?: string } };
}

const product = (overrides: object = {}) => ({
  type: 'PRODUCT',
  title: 'Aspa para ventilador Samurai 18"',
  description: 'Aspa plástica de repuesto.',
  externalRef: null,
  brand: 'Samurai',
  modelReference: null,
  categoryId: productCategory,
  offer: { priceType: 'FIXED', priceAmount: 18_000, unit: 'UNIT', availability: 'IN_STOCK' },
  ...overrides,
});
const service = (overrides: object = {}) => ({
  type: 'SERVICE',
  title: 'Destape de cañerías a domicilio',
  description: null,
  externalRef: null,
  offer: {
    serviceTypeId: serviceType,
    pricingModel: 'QUOTE',
    priceAmount: null,
    visitFeeAmount: 0,
  },
  ...overrides,
});
const create = (body: object, who = boss, businessId = business) =>
  api(who, 'POST', `${org}/listings`, { businessId, ...body });
async function created(body: object = product(), businessId = business): Promise<string> {
  const { status, json } = await create(body, boss, businessId);
  expect(status, JSON.stringify(json)).toBe(201);
  return json.id;
}
const act = (id: string, action: string, who = boss) =>
  api(who, 'POST', `${org}/listings/${id}/${action}`);
const save = (id: string, body: object, who = boss) =>
  api(who, 'PUT', `${org}/listings/${id}`, body);
const setStatus = (id: string, status: string) =>
  owner.query('update listings set status = $2 where id = $1', [id, status]);
const setLimit = (limit: number) =>
  owner.query('update organizations set listing_limit = $2 where id = $1', [org, limit]);

beforeAll(async () => {
  Logger.overrideLogger(false);
  const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = module.createNestApplication<NestExpressApplication>({ logger: false });
  configureApp(app);
  await app.listen(0, '127.0.0.1');
  base = await app.getUrl();
  db = app.get(DatabaseService);
  productCategory = (
    await owner.query(
      "select id from categories where 'PRODUCT' = any(allowed_listing_types) and is_active limit 1",
    )
  ).rows[0].id;
  const type = await owner.query(
    "select id, category_id from service_types where slug = 'destape-de-canerias'",
  );
  serviceType = type.rows[0].id;
  serviceCategory = type.rows[0].category_id;
});
beforeEach(async () => {
  org = await acceptedOrganization();
  business = await createBusiness(org);
  boss = await member(org, 'OWNER');
  employee = await member(org, 'EMPLOYEE');
});
afterAll(async () => {
  await app?.close();
  await owner.end();
});

describe('crear y editar', () => {
  it('guarda un producto como borrador, con precio y disponibilidad', async () => {
    const { status, json } = await create(product(), employee);
    expect(status, JSON.stringify(json)).toBe(201);
    expect(json).toMatchObject({ ...product(), businessId: business, status: 'DRAFT', images: [] });
    expect(json.slug).toMatch(/^aspa-para-ventilador-samurai-18-[0-9a-f]{8}$/);
    expect((await api(employee, 'GET', `${org}/listings/${json.id}`)).json).toEqual(json);
  });

  it('un servicio toma la categoría de su tipo', async () => {
    const { status, json } = await create(service());
    expect(status, JSON.stringify(json)).toBe(201);
    expect(json).toMatchObject({ ...service(), categoryId: serviceCategory });
  });

  it.each([
    ['título corto', () => product({ title: 'Aspa' })],
    ['precio fijo sin valor', () => product({ offer: { ...product().offer, priceAmount: null } })],
    [
      'a consultar con valor',
      () => product({ offer: { ...product().offer, priceType: 'ON_REQUEST' } }),
    ],
    ['centavos', () => product({ offer: { ...product().offer, priceAmount: 10.5 } })],
    ['precio cero', () => product({ offer: { ...product().offer, priceAmount: 0 } })],
    ['categoría de servicios', () => product({ categoryId: serviceCategory })],
    ['categoría inexistente', () => product({ categoryId: randomUUID() })],
    [
      'servicio inexistente',
      () => service({ offer: { ...service().offer, serviceTypeId: randomUUID() } }),
    ],
    ['oferta del otro tipo', () => service({ offer: product().offer })],
  ])('rechaza %s', async (_, body) => {
    expect((await create(body())).status).toBe(400);
  });

  it('no cambia de tipo', async () => {
    expect((await save(await created(), service())).status).toBe(400);
  });

  it('el código no se repite en el negocio, sin distinguir mayúsculas', async () => {
    const id = await created(product({ externalRef: 'ab-1' }));
    expect((await create(product({ externalRef: ' AB-1 ' }))).status).toBe(409);
    await created(product({ externalRef: 'ab-1' }), await createBusiness(org));
    expect((await save(id, product({ externalRef: 'AB-1' }))).status).toBe(200);
  });

  it('corregir el texto no confirma el precio; cambiarlo o confirmarlo, sí', async () => {
    const id = await created();
    const old = async () => {
      await owner.query(
        "update listings set last_confirmed_at = now() - interval '9 days' where id = $1",
        [id],
      );
      await owner.query(
        "update product_offers set availability_confirmed_at = now() - interval '9 days' where listing_id = $1",
        [id],
      );
    };
    const ages = async () => {
      const { rows } = await owner.query(
        `select l.last_confirmed_at > now() - interval '1 day' as listing,
           o.availability_confirmed_at > now() - interval '1 day' as offer
         from listings l join product_offers o on o.listing_id = l.id where l.id = $1`,
        [id],
      );
      return rows[0];
    };
    await old();
    await save(id, product({ title: 'Aspa corregida' }));
    expect(await ages()).toEqual({ listing: false, offer: false });
    expect((await act(id, 'confirm', employee)).status).toBe(200);
    expect(await ages()).toEqual({ listing: true, offer: true });
    await old();
    const offer = { ...product().offer, availability: 'UNKNOWN' };
    await save(id, product({ offer }));
    expect(await ages()).toEqual({ listing: true, offer: null });
  });
});

describe('estados', () => {
  it('se publica, se pausa, se reanuda y se archiva', async () => {
    const id = await created();
    for (const [action, status] of [
      ['publish', 'PUBLISHED'],
      ['pause', 'PAUSED'],
      ['publish', 'PUBLISHED'],
      ['archive', 'ARCHIVED'],
    ]) {
      const { status: code, json } = await act(id, action!);
      expect(code, JSON.stringify(json)).toBe(200);
      expect(json.status).toBe(status);
    }
    const { rows } = await owner.query(
      `select changes->>'to' as "to" from audit_logs where organization_id = $1 order by id`,
      [org],
    );
    expect(rows.map((row) => row.to)).toEqual(['PUBLISHED', 'PAUSED', 'PUBLISHED', 'ARCHIVED']);
    // Archivada es definitivo.
    expect((await act(id, 'publish')).status).toBe(409);
    expect((await save(id, product())).status).toBe(409);
    expect((await api(boss, 'PUT', `${org}/listings/${id}/images`, { mediaIds: [] })).status).toBe(
      409,
    );
  });

  it.each(['PENDING_REVIEW', 'SUSPENDED'])('el negocio no saca de %s', async (status) => {
    const id = await created();
    await setStatus(id, status);
    for (const action of ['publish', 'pause', 'archive']) {
      expect((await act(id, action)).status, action).toBe(409);
    }
    expect((await save(id, product({ title: 'Título corregido' }))).json.status).toBe(status);
  });

  it('va a revisión si el negocio no está activo', async () => {
    const id = await created(product(), await createBusiness(org, 'DRAFT'));
    expect((await act(id, 'publish')).json.status).toBe('PENDING_REVIEW');
  });

  it.each(['Ver www.otra-tienda.com', 'Pídelo en otratienda.co', 'https://wa.me/57300'])(
    'va a revisión si el texto trae un enlace: %s',
    async (description) => {
      const id = await created(product({ description }));
      expect((await act(id, 'publish')).json.status).toBe('PENDING_REVIEW');
    },
  );

  it('añadir un enlace a una publicada la envía a revisión; cambiar el precio, no', async () => {
    const id = await created();
    await act(id, 'publish');
    const offer = { ...product().offer, priceAmount: 20_000 };
    expect((await save(id, product({ offer }))).json.status).toBe('PUBLISHED');
    const edited = await save(id, product({ offer, description: 'Mira mi-tienda.com' }));
    expect(edited.json.status).toBe('PENDING_REVIEW');
  });

  it('pausar, añadir un enlace y reanudar no evita la revisión', async () => {
    const id = await created();
    await act(id, 'publish');
    await act(id, 'pause');
    expect((await save(id, product({ description: 'Mira mi-tienda.com' }))).json.status).toBe(
      'PAUSED',
    );
    expect((await act(id, 'publish')).json.status).toBe('PENDING_REVIEW');
  });

  it('una rechazada vuelve a borrador al corregirla y conserva el motivo', async () => {
    const id = await created();
    await owner.query(
      "update listings set status = 'REJECTED', status_reason = 'Falta la medida' where id = $1",
      [id],
    );
    expect((await act(id, 'publish')).status).toBe(409);
    const edited = await save(id, product({ title: 'Aspa de 18 pulgadas' }));
    expect(edited.json).toMatchObject({ status: 'DRAFT', statusReason: 'Falta la medida' });
    expect((await act(id, 'publish')).json).toMatchObject({
      status: 'PUBLISHED',
      statusReason: null,
    });
  });

  it('no publica sin propietario aceptado ni con una categoría desactivada (CA-07)', async () => {
    const id = await created();
    await owner.query('update organizations set owner_accepted_at = null where id = $1', [org]);
    expect((await act(id, 'publish')).status).toBe(409);
    await owner.query('update organizations set owner_accepted_at = now() where id = $1', [org]);
    const { rows } = await owner.query(
      `insert into categories (name, slug, vertical, allowed_listing_types, is_active)
       values ($1, $1, 'FUTURE', '{PRODUCT}', false) returning id`,
      [`c-${randomBytes(4).toString('hex')}`],
    );
    await owner.query('update listings set category_id = $2 where id = $1', [id, rows[0].id]);
    expect((await act(id, 'publish')).json.detail).toContain('categoría');
  });
});

describe('límite de la organización', () => {
  it('suma todos los negocios y cuenta publicadas, pausadas y en revisión', async () => {
    await setLimit(3);
    const other = await createBusiness(org, 'DRAFT');
    const [a, b, c, d] = [
      await created(),
      await created(),
      await created(product(), other),
      await created(),
    ];
    await act(a, 'publish');
    await act(b, 'publish');
    await act(b, 'pause');
    expect((await act(c, 'publish')).json.status).toBe('PENDING_REVIEW');
    const { status, json } = await act(d, 'publish');
    expect(status).toBe(409);
    expect(json.detail).toContain('límite');
    expect((await api<ListingList>(boss, 'GET', `${org}/listings`)).json.used).toBe(3);
    await act(a, 'archive');
    expect((await act(d, 'publish')).status).toBe(200);
    // Un negocio archivado libera su cupo.
    await owner.query("update businesses set status = 'ARCHIVED' where id = $1", [other]);
    expect((await act(await created(), 'publish')).status).toBe(200);
  });

  it('no se rebasa con publicaciones simultáneas', async () => {
    await setLimit(2);
    const ids = [await created(), await created(), await created(), await created()];
    const results = await Promise.all(ids.map((id) => act(id, 'publish')));
    expect(results.map(({ status }) => status).sort()).toEqual([200, 200, 409, 409]);
  });

  it('si el límite baja, deja elegir cuáles reanudar sin pasarse', async () => {
    const ids = [await created(), await created(), await created()];
    for (const id of ids) {
      await act(id, 'publish');
      await act(id, 'pause');
    }
    await setLimit(1);
    expect((await act(ids[0]!, 'publish')).status).toBe(200);
    expect((await act(ids[1]!, 'publish')).status).toBe(409);
  });
});

describe('fotos', () => {
  const images = (id: string, mediaIds: string[], who = boss) =>
    api(who, 'PUT', `${org}/listings/${id}/images`, { mediaIds });
  const expired = async () =>
    (await db.asQueue((tx) => tx.execute(sql`select id from app.take_expired_media()`))).rows.map(
      (row) => row.id,
    );

  it('sube, procesa y muestra una foto en tres tamaños', async () => {
    const file = await sharp({
      create: { width: 2000, height: 1000, channels: 3, background: '#336699' },
    })
      .jpeg()
      .toBuffer();
    const upload = await api<Upload>(employee, 'POST', `${org}/media/uploads`, {
      purpose: 'LISTING_IMAGE',
      filename: 'foto.jpg',
      contentType: 'image/jpeg',
      sizeBytes: file.length,
    });
    expect(upload.status).toBe(201);
    await fetch(upload.json.url, {
      method: 'PUT',
      body: new Uint8Array(file),
      headers: { 'content-type': 'image/jpeg' },
    });
    await api(employee, 'POST', `${org}/media/${upload.json.id}/complete`);
    // Antes puede haber publicaciones por indexar.
    while (await app.get(JobRunner).runNext());
    const { status, json } = await images(await created(), [upload.json.id], employee);
    expect(status, JSON.stringify(json)).toBe(200);
    const large = await fetch(json.images[0]!.image!.large);
    const { width } = await sharp(Buffer.from(await large.arrayBuffer())).metadata();
    expect(width).toBe(1600);
  });

  it('guarda el orden, la portada y los cambios', async () => {
    const id = await created();
    const [a, b, c] = [await readyImage(), await readyImage(), await readyImage()];
    const order = async (ids: string[]) =>
      (await images(id, ids)).json.images.map(({ mediaId }) => mediaId);
    expect(await order([a, b, c])).toEqual([a, b, c]);
    expect(await order([c, a])).toEqual([c, a]);
    const list = await api<ListingList>(boss, 'GET', `${org}/listings`);
    expect(list.json.items[0]!.cover!.small).toContain(c);
    expect(await order([])).toEqual([]);
  });

  it('admite ocho, sin repetir, listas, propias y de una sola publicación', async () => {
    const id = await created();
    const nine = await Promise.all(Array.from({ length: 9 }, () => readyImage()));
    expect((await images(id, nine)).status).toBe(400);
    expect((await images(id, nine.slice(0, 8))).status).toBe(200);
    expect((await images(id, [nine[0]!, nine[0]!])).status).toBe(400);
    const wrong = [
      await readyImage(org, { status: 'PROCESSING' }),
      await readyImage(org, { purpose: 'BUSINESS_LOGO' }),
      await readyImage(await createOrganization()),
      randomUUID(),
    ];
    for (const media of wrong) expect((await images(id, [media])).status).toBe(400);
    expect((await images(await created(), [nine[0]!])).status).toBe(400);
    // Un intento rechazado no pierde las que había.
    expect((await api(boss, 'GET', `${org}/listings/${id}`)).json.images).toHaveLength(8);
  });

  it('la limpieza no borra una foto en uso, y sí la que se quitó', async () => {
    const id = await created();
    const media = await readyImage();
    const age = () =>
      owner.query(
        `do $$ begin
          alter table media_assets disable trigger media_assets_updated_at;
          update media_assets set updated_at = now() - interval '25 hours' where id = '${media}';
          alter table media_assets enable trigger media_assets_updated_at;
        end $$`,
      );
    await images(id, [media]);
    await age();
    expect(await expired()).not.toContain(media);
    await images(id, []);
    expect(await expired(), 'recién quitada').not.toContain(media);
    await age();
    expect(await expired()).toContain(media);
  });
});

describe('fotos en lote (RF-IMP-06)', () => {
  const match = (names: string[], who = boss, businessId = business, orgId = org) =>
    api<PhotoMatches>(who, 'POST', `${orgId}/listings/match-photos`, { businessId, names });

  it('reconoce cada archivo por código o título y dice cuántas fotos hay', async () => {
    const coded = await created(product({ externalRef: 'A100' }));
    const titled = await created(service());
    const archived = await created(product({ externalRef: 'B200' }));
    await act(archived, 'archive');
    await api(boss, 'PUT', `${org}/listings/${coded}/images`, {
      mediaIds: [await readyImage(), await readyImage()],
    });
    const names = ['a100-2.jpg', 'A100.jpg', 'destape de canerias a domicilio.png', 'B200.jpg'];
    // Un empleado también edita publicaciones.
    const { status, json } = await match(names, employee);
    expect(status).toBe(200);
    expect(json.files).toEqual([
      { name: names[0], listingId: coded, position: 2, problem: null },
      { name: names[1], listingId: coded, position: 1, problem: null },
      { name: names[2], listingId: titled, position: 1, problem: null },
      { name: names[3], listingId: null, position: 1, problem: 'NOT_FOUND' },
    ]);
    expect(json.listings).toHaveLength(2);
    expect(json.listings).toContainEqual({
      id: coded,
      title: product().title,
      externalRef: 'A100',
      photos: 2,
    });
  });

  it('solo mira el negocio elegido, de la propia organización (CA-05)', async () => {
    const other = await createBusiness(org);
    await created(product({ externalRef: 'A100' }), other);
    expect((await match(['A100.jpg'])).json.files[0]!.problem).toBe('NOT_FOUND');
    const foreignOrg = await acceptedOrganization();
    const foreigner = await member(foreignOrg, 'OWNER');
    expect((await match(['A100.jpg'], foreigner, other, foreignOrg)).status).toBe(400);
    expect((await match(['A100.jpg'], foreigner)).status).toBe(404);
    const archived = await createBusiness(org, 'ARCHIVED');
    expect((await match(['A100.jpg'], boss, archived)).status).toBe(400);
  });

  it('admite de 1 a 200 archivos', async () => {
    expect((await match([])).status).toBe(400);
    expect((await match(Array.from({ length: 201 }, (_, index) => `${index}.jpg`))).status).toBe(
      400,
    );
    expect((await match(Array.from({ length: 200 }, (_, index) => `${index}.jpg`))).status).toBe(
      200,
    );
  });
});

describe('lista', () => {
  it('filtra por estado y negocio, y no muestra archivadas sin pedirlas', async () => {
    const other = await createBusiness(org);
    const [draft, published, archived] = [
      await created(),
      await created(service(), other),
      await created(),
    ];
    await act(published, 'publish');
    await act(archived, 'archive');
    const ids = async (filter: string) => {
      const { json } = await api<ListingList>(boss, 'GET', `${org}/listings${filter}`);
      return json.items.map(({ id }) => id);
    };
    expect(await ids('')).toEqual([published, draft]);
    expect(await ids('?status=PUBLISHED')).toEqual([published]);
    expect(await ids('?status=ARCHIVED')).toEqual([archived]);
    expect(await ids(`?businessId=${business}`)).toEqual([draft]);
    expect((await api(boss, 'GET', `${org}/listings?status=OTRO`)).status).toBe(400);
    const { json } = await api<ListingList>(boss, 'GET', `${org}/listings`);
    expect(json.items).toMatchObject([
      { type: 'SERVICE', priceType: 'QUOTE', priceAmount: null, availability: null },
      { type: 'PRODUCT', priceType: 'FIXED', priceAmount: 18_000, availability: 'IN_STOCK' },
    ]);
  });

  it('pagina sin repetir ni saltar', async () => {
    const ids: string[] = [];
    for (let count = 0; count < 26; count++) ids.push(await created());
    const first = (await api<ListingList>(boss, 'GET', `${org}/listings`)).json;
    expect(first.items).toHaveLength(24);
    const next = `${org}/listings?cursor=${first.nextCursor}`;
    const second = (await api<ListingList>(boss, 'GET', next)).json;
    expect(second.nextCursor).toBeNull();
    expect([...first.items, ...second.items].map(({ id }) => id)).toEqual(ids.reverse());
  });
});

describe('permisos y aislamiento', () => {
  const direct = (who: Person, statement: ReturnType<typeof sql>) =>
    db.asOrganization(who.id, org, async (tx) => (await tx.execute(statement)).rows);

  it('un empleado edita, pero no publica, pausa ni archiva', async () => {
    const id = await created();
    expect((await save(id, product({ title: 'Otro título' }), employee)).status).toBe(200);
    for (const action of ['publish', 'pause', 'archive']) {
      expect((await act(id, action, employee)).status).toBe(403);
    }
    await expect(
      direct(employee, sql`select app.transition_listing(${id}, 'PUBLISH')`),
    ).rejects.toMatchObject({ cause: { code: 'MP403' } });
  });

  it('otra organización recibe 404 y no lista las ajenas, aunque sean públicas (CA-05)', async () => {
    const id = await created();
    await act(id, 'publish');
    const foreignOrg = await acceptedOrganization();
    const foreigner = await member(foreignOrg, 'OWNER');
    const path = `${foreignOrg}/listings`;
    expect((await api<ListingList>(foreigner, 'GET', path)).json.items).toEqual([]);
    expect((await api(foreigner, 'GET', `${path}/${id}`)).status).toBe(404);
    expect((await api(foreigner, 'PUT', `${path}/${id}`, product())).status).toBe(404);
    expect((await api(foreigner, 'PUT', `${path}/${id}/images`, { mediaIds: [] })).status).toBe(
      404,
    );
    for (const action of ['publish', 'pause', 'archive', 'confirm']) {
      expect((await api(foreigner, 'POST', `${path}/${id}/${action}`)).status).toBe(404);
    }
    const inForeignBusiness = { businessId: business, ...product() };
    expect((await api(foreigner, 'POST', path, inForeignBusiness)).status).toBe(400);
  });

  it('no crea en un negocio archivado', async () => {
    const archived = await createBusiness(org, 'ARCHIVED');
    expect((await create(product(), boss, archived)).status).toBe(400);
  });

  it('la base impide saltarse la API', async () => {
    const id = await created();
    const denied = async (statement: ReturnType<typeof sql>, who = boss) =>
      expect(direct(who, statement)).rejects.toMatchObject({ cause: { code: '42501' } });
    await denied(sql`update listings set status = 'PUBLISHED' where id = ${id}`);
    await denied(sql`update listings set business_id = ${business} where id = ${id}`);
    await denied(sql`delete from listings where id = ${id}`);
    await denied(sql`delete from listing_images`);
    await denied(sql`update product_offers set branch_id = null`);
    // Una oferta de servicio en un producto.
    await denied(sql`
      insert into service_offers (organization_id, listing_id, service_type_id, pricing_model,
        created_by, updated_by)
      values (${org}, ${id}, ${serviceType}, 'QUOTE', ${boss.id}, ${boss.id})`);
    for (const table of ['listings', 'listing_images', 'product_offers', 'service_offers']) {
      const read = sql`select 1 from ${sql.identifier(table)}`;
      await expect(db.asPublic((tx) => tx.execute(read))).rejects.toMatchObject({
        cause: { code: '42501' },
      });
    }
  });
});
