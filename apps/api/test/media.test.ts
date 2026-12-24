import { randomBytes } from 'node:crypto';
import type { Business, Media, Upload } from '@marketplace/contracts';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { sql } from 'drizzle-orm';
import sharp from 'sharp';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { DatabaseService } from '../src/database/database.service.js';
import { hashToken } from '../src/modules/auth/auth-crypto.js';
import { JobRunner } from '../src/modules/jobs/index.js';
import { MediaProcessor, Storage } from '../src/modules/media/index.js';
import { addMember, createOrganization, createUser, owner } from './isolation/fixtures.js';

interface Person {
  id: string;
  cookie: string;
}

let app: NestExpressApplication;
let base: string;
let db: DatabaseService;
let runner: JobRunner;
let storage: Storage;
let jpeg: Buffer;
let categoryId: string;
let orgA: string;
let orgB: string;
let ana: Person;
let beto: Person;
let employee: Person;

async function person(orgId: string, role: string): Promise<Person> {
  const id = await createUser();
  await addMember(orgId, id, role);
  const token = randomBytes(32).toString('base64url');
  await owner.query(
    "insert into sessions (user_id, token_hash, expires_at) values ($1, $2, now() + interval '1 hour')",
    [id, hashToken(token)],
  );
  return { id, cookie: `session=${token}` };
}

async function api<T>(who: Person, method: string, path: string, body?: unknown) {
  const response = await fetch(`${base}/api/v1/orgs/${path}`, {
    method,
    headers: {
      'content-type': 'application/json',
      origin: 'http://localhost:3000',
      cookie: who.cookie,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: response.status, json: (await response.json()) as T };
}

const requestUpload = (who: Person, orgId: string, overrides: object = {}) =>
  api<Upload>(who, 'POST', `${orgId}/media/uploads`, {
    purpose: 'BUSINESS_LOGO',
    filename: 'Mi casa.jpg',
    contentType: 'image/jpeg',
    sizeBytes: jpeg.length,
    ...overrides,
  });
const put = (url: string, body: Buffer, contentType = 'image/jpeg') =>
  fetch(url, {
    method: 'PUT',
    body: new Uint8Array(body),
    headers: { 'content-type': contentType },
  });
const complete = (who: Person, orgId: string, id: string) =>
  api<Media>(who, 'POST', `${orgId}/media/${id}/complete`);
const row = async (id: string) =>
  (await owner.query('select * from media_assets where id = $1', [id])).rows[0];

/** Sube, procesa y devuelve el identificador. */
async function uploaded(who: Person, orgId: string, body = jpeg): Promise<string> {
  const { status, json } = await requestUpload(who, orgId, { sizeBytes: body.length });
  expect(status, JSON.stringify(json)).toBe(201);
  expect((await put(json.url, body)).status).toBe(200);
  expect((await complete(who, orgId, json.id)).json.status).toBe('PROCESSING');
  expect(await runner.runNext()).toBe(true);
  return json.id;
}
async function business(who: Person, orgId: string): Promise<string> {
  const { status, json } = await api<Business>(who, 'POST', `${orgId}/businesses`, {
    name: `Negocio ${randomBytes(4).toString('hex')}`,
    description: null,
    whatsappPhone: null,
    publicPhone: null,
    primaryCategoryId: categoryId,
    otherCategoryIds: [],
  });
  expect(status).toBe(201);
  return json.id;
}
const age = (id: string) =>
  owner.query(
    `do $$ begin
      alter table media_assets disable trigger media_assets_updated_at;
      update media_assets set updated_at = now() - interval '25 hours' where id = '${id}';
      alter table media_assets enable trigger media_assets_updated_at;
    end $$`,
  );
const denied = (work: Promise<unknown>) =>
  expect(work).rejects.toMatchObject({ cause: { code: '42501' } });

beforeAll(async () => {
  Logger.overrideLogger(false);
  const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = module.createNestApplication<NestExpressApplication>({ logger: false });
  configureApp(app);
  await app.listen(0, '127.0.0.1');
  base = await app.getUrl();
  db = app.get(DatabaseService);
  runner = app.get(JobRunner);
  storage = app.get(Storage);
  jpeg = await sharp({ create: { width: 800, height: 600, channels: 3, background: '#336699' } })
    .withExif({ IFD0: { Make: 'TELEFONO' } })
    .jpeg()
    .toBuffer();
  categoryId = (await owner.query("select id from categories where slug = 'plomeria'")).rows[0].id;
  [orgA, orgB] = [await createOrganization(), await createOrganization()];
  ana = await person(orgA, 'OWNER');
  beto = await person(orgB, 'OWNER');
  employee = await person(orgA, 'EMPLOYEE');
});
afterAll(async () => {
  await app?.close();
  await owner.end();
});

// Otras pruebas dejan publicaciones por indexar.
beforeEach(async () => {
  while (await runner.runNext());
});

describe('subir y procesar', () => {
  it('publica tres tamaños sin metadatos y borra el original', async () => {
    const id = await uploaded(ana, orgA);
    const media = await row(id);
    expect(media).toMatchObject({
      status: 'READY',
      organization_id: orgA,
      owner_user_id: ana.id,
      mime_type: 'image/jpeg',
      size_bytes: jpeg.length,
      width: 800,
      height: 600,
    });
    expect(media.storage_key).not.toContain('casa');
    expect(await storage.readPrivate(media.storage_key, 1e8)).toBeNull();
    expect(Object.keys(media.variants).sort()).toEqual(['large', 'medium', 'small']);
    for (const key of Object.values<string>(media.variants)) {
      // Sin firma ni sesión: así la verá cualquier visitante.
      const response = await fetch(storage.publicUrl(key));
      expect(response.status).toBe(200);
      expect(response.headers.get('content-type')).toBe('image/webp');
      const body = Buffer.from(await response.arrayBuffer());
      expect((await sharp(body).metadata()).exif).toBeUndefined();
    }
  });

  it('lo subido no es público mientras se procesa', async () => {
    const { json } = await requestUpload(ana, orgA);
    await put(json.url, jpeg);
    const { origin, pathname } = new URL(json.url);
    expect((await fetch(origin + pathname)).status).toBe(403);
  });

  it('un archivo disfrazado de imagen se rechaza y se borra', async () => {
    const id = await uploaded(ana, orgA, Buffer.from('<html><script>alert(1)</script></html>'));
    const media = await row(id);
    expect(media).toMatchObject({ status: 'REJECTED', variants: null });
    expect(await storage.readPrivate(media.storage_key, 1e8)).toBeNull();
    expect((await api<Media>(ana, 'GET', `${orgA}/media/${id}`)).json.status).toBe('REJECTED');
  });

  it('avisar sin haber subido nada también termina en rechazo', async () => {
    const { json } = await requestUpload(ana, orgA);
    await complete(ana, orgA, json.id);
    await runner.runNext();
    expect((await row(json.id)).status).toBe('REJECTED');
  });

  it('la URL solo sirve para el tipo y el tamaño declarados', async () => {
    const { json } = await requestUpload(ana, orgA);
    expect((await put(json.url, jpeg, 'text/html')).status).toBe(403);
    expect((await put(json.url, Buffer.concat([jpeg, jpeg]))).status).toBe(403);
    expect((await put(json.url, jpeg)).status).toBe(200);
    expect(new URL(json.url).searchParams.get('X-Amz-Expires')).toBe('300');
  });

  it('no lee más del máximo aunque el almacenamiento tenga un archivo mayor', async () => {
    const { json } = await requestUpload(ana, orgA);
    await put(json.url, jpeg);
    const { storage_key: key } = await row(json.id);
    expect(await storage.readPrivate(key, jpeg.length - 1)).toBe('too-large');
    expect(await storage.readPrivate(key, jpeg.length)).toEqual(jpeg);
  });

  it('avisar dos veces no crea dos tareas ni vuelve a procesar', async () => {
    const { json } = await requestUpload(ana, orgA);
    await put(json.url, jpeg);
    await Promise.all([complete(ana, orgA, json.id), complete(ana, orgA, json.id)]);
    expect(await runner.runNext()).toBe(true);
    expect((await complete(ana, orgA, json.id)).json.status).toBe('READY');
    expect(await runner.runNext()).toBe(false);
  });

  it('repetir la tarea no cambia el resultado', async () => {
    const id = await uploaded(ana, orgA);
    const before = await row(id);
    const { rows } = await owner.query(
      `update jobs set status = 'QUEUED' where subject_id = $1 returning id`,
      [id],
    );
    expect(await runner.runNext()).toBe(true);
    expect(await row(id)).toEqual(before);
    const job = await owner.query('select status from jobs where id = $1', [rows[0].id]);
    expect(job.rows[0].status).toBe('SUCCEEDED');
  });

  it.each([
    { contentType: 'image/svg+xml' },
    { sizeBytes: 10 * 1024 * 1024 + 1 },
    { sizeBytes: 0 },
    { purpose: 'IMPORT_FILE' },
    { filename: '' },
  ])('rechaza %j', async (overrides) => {
    expect((await requestUpload(ana, orgA, overrides)).status).toBe(400);
  });
});

describe('logo del negocio', () => {
  it('se asocia, se cambia y se quita', async () => {
    const [id, first, second] = [
      await business(ana, orgA),
      await uploaded(ana, orgA),
      await uploaded(ana, orgA),
    ];
    const path = `${orgA}/businesses/${id}`;
    const set = await api<Business>(ana, 'PUT', `${path}/logo`, { mediaId: first });
    expect(set.status, JSON.stringify(set.json)).toBe(200);
    expect(set.json.logo!.small).toMatch(new RegExp(`/images/${first}/small\\.webp$`));
    expect((await fetch(set.json.logo!.large)).status).toBe(200);
    await api(ana, 'PUT', `${path}/logo`, { mediaId: second });
    const changed = await api<Business>(employee, 'GET', path);
    expect(changed.json.logo!.small).toContain(second);
    const removed = await api<Business>(ana, 'DELETE', `${path}/logo`);
    expect(removed.json.logo).toBeNull();
  });

  it('no acepta un archivo sin procesar, rechazado o de otra organización', async () => {
    const path = `${orgA}/businesses/${await business(ana, orgA)}/logo`;
    const pending = (await requestUpload(ana, orgA)).json.id;
    const rejected = await uploaded(ana, orgA, Buffer.from('no'));
    const foreign = await uploaded(beto, orgB);
    for (const mediaId of [pending, rejected, foreign]) {
      expect((await api(ana, 'PUT', path, { mediaId })).status).toBe(400);
    }
  });

  it('un negocio archivado no cambia de logo', async () => {
    const [id, media] = [await business(ana, orgA), await uploaded(ana, orgA)];
    await owner.query("update businesses set status = 'ARCHIVED' where id = $1", [id]);
    const path = `${orgA}/businesses/${id}/logo`;
    expect((await api(ana, 'PUT', path, { mediaId: media })).status).toBe(409);
  });
});

it('sin almacenamiento explica que todavía no está disponible', async () => {
  const spy = vi.spyOn(storage, 'configured', 'get').mockReturnValue(false);
  const { status, json } = await requestUpload(ana, orgA);
  spy.mockRestore();
  expect(status).toBe(503);
  expect(json).toMatchObject({ detail: 'Subir archivos todavía no está disponible.' });
});

describe('aislamiento', () => {
  it('otra organización no ve ni completa un archivo', async () => {
    const { json } = await requestUpload(ana, orgA);
    expect((await api(beto, 'GET', `${orgB}/media/${json.id}`)).status).toBe(404);
    expect((await complete(beto, orgB, json.id)).status).toBe(404);
    expect((await api(beto, 'GET', `${orgA}/media/${json.id}`)).status).toBe(404);
  });

  it('un empleado ve los archivos, pero no sube ni asocia logos', async () => {
    const id = await uploaded(ana, orgA);
    expect((await api(employee, 'GET', `${orgA}/media/${id}`)).status).toBe(200);
    expect((await requestUpload(employee, orgA)).status).toBe(403);
    const photo = { purpose: 'LISTING_IMAGE' };
    expect((await requestUpload(employee, orgA, photo)).status).toBe(201);
    const path = `${orgA}/businesses/${await business(ana, orgA)}/logo`;
    expect((await api(employee, 'PUT', path, { mediaId: id })).status).toBe(403);
    // Tampoco saltándose la API.
    await expect(
      db.asOrganization(employee.id, orgA, (tx) =>
        tx.execute(sql`select * from app.create_media('BUSINESS_LOGO', 'x')`),
      ),
    ).rejects.toMatchObject({ cause: { code: 'MP403' } });
  });

  it('el panel no escribe en la tabla ni en el logo directamente', async () => {
    const id = await uploaded(ana, orgA);
    const direct = (statement: ReturnType<typeof sql>) =>
      denied(db.asOrganization(ana.id, orgA, (tx) => tx.execute(statement)));
    await direct(sql`update media_assets set status = 'READY' where id = ${id}`);
    await direct(sql`delete from media_assets where id = ${id}`);
    await direct(sql`update businesses set logo_media_id = ${id}`);
    await denied(db.asPublic((tx) => tx.execute(sql`select 1 from media_assets`)));
  });

  it('el worker solo ve y cierra el archivo de su tarea en ejecución', async () => {
    const mine = (await requestUpload(ana, orgA)).json.id;
    const other = (await requestUpload(beto, orgB)).json.id;
    await complete(ana, orgA, mine);
    await complete(beto, orgB, other);
    const { rows } = await owner.query('select id from jobs where subject_id = $1', [mine]);
    const job = rows[0].id;
    const visible = () =>
      db.asJob(job, async (tx) => (await tx.execute(sql`select id from media_assets`)).rows);
    expect(await visible(), 'en cola todavía').toEqual([]);
    await owner.query("update jobs set status = 'RUNNING', locked_at = now() where id = $1", [job]);
    expect(await visible()).toEqual([{ id: mine }]);

    const update = (statement: ReturnType<typeof sql>) =>
      db.asJob(job, async (tx) => (await tx.execute(statement)).rowCount);
    expect(await update(sql`update media_assets set status = 'REJECTED' where id = ${other}`)).toBe(
      0,
    );
    await denied(update(sql`update media_assets set organization_id = ${orgB}`));
    await denied(
      db.asJob(job, (tx) => tx.execute(sql`select original_filename from media_assets`)),
    );
    expect(await update(sql`update media_assets set status = 'REJECTED'`)).toBe(1);
    expect(await update(sql`update media_assets set status = 'REJECTED'`), 'ya cerrado').toBe(0);
    await owner.query("update jobs set status = 'CANCELLED' where subject_id = any($1)", [
      [mine, other],
    ]);
  });
});

describe('limpieza a las 24 horas', () => {
  it('borra lo que nadie usa y conserva el logo en uso', async () => {
    const [unused, used, recent] = [
      await uploaded(ana, orgA),
      await uploaded(ana, orgA),
      await uploaded(ana, orgA),
    ];
    const abandoned = (await requestUpload(ana, orgA)).json;
    await put(abandoned.url, jpeg);
    const { storage_key: original } = await row(abandoned.id);
    const path = `${orgA}/businesses/${await business(ana, orgA)}/logo`;
    await api(ana, 'PUT', path, { mediaId: used });
    for (const id of [unused, used, abandoned.id]) await age(id);

    const file = (id: string) => fetch(storage.publicUrl(`images/${id}/small.webp`));
    await app.get(MediaProcessor).removeExpired();
    expect(await row(unused)).toBeUndefined();
    expect((await file(unused)).status).not.toBe(200);
    expect(await row(abandoned.id)).toBeUndefined();
    expect(await storage.readPrivate(original, 1e8)).toBeNull();
    for (const id of [used, recent]) {
      expect((await row(id)).status).toBe('READY');
      expect((await file(id)).status).toBe(200);
    }
  });

  it('el logo reemplazado espera 24 horas desde el cambio', async () => {
    const path = `${orgA}/businesses/${await business(ana, orgA)}/logo`;
    const id = await uploaded(ana, orgA);
    await api(ana, 'PUT', path, { mediaId: id });
    await age(id);
    await api(ana, 'DELETE', path);
    await app.get(MediaProcessor).removeExpired();
    expect((await row(id)).status).toBe('READY');
  });

  it('solo el worker puede limpiar, y nunca borra un archivo vigente', async () => {
    const id = await uploaded(ana, orgA);
    await db.asQueue((tx) => tx.execute(sql`select app.forget_media(${id})`));
    expect(await row(id)).toBeDefined();
    await denied(
      db.asOrganization(ana.id, orgA, (tx) =>
        tx.execute(sql`select * from app.take_expired_media()`),
      ),
    );
  });
});
