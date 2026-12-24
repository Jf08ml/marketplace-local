import { randomBytes } from 'node:crypto';
import type { ImportJob, ImportList, ImportRowList, Upload } from '@marketplace/contracts';
import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { DatabaseService } from '../src/database/database.service.js';
import { hashToken } from '../src/modules/auth/auth-crypto.js';
import { ImportValidator } from '../src/modules/imports/index.js';
import { JobRunner } from '../src/modules/jobs/index.js';
import { Storage } from '../src/modules/media/index.js';
import { addMember, createOrganization, createUser, owner } from './isolation/fixtures.js';

interface Person {
  id: string;
  cookie: string;
}

let app: NestExpressApplication;
let base: string;
let db: DatabaseService;
let runner: JobRunner;
let validator: ImportValidator;
let storage: Storage;
let orgA: string;
let orgB: string;
let ana: Person;
let beto: Person;
let employee: Person;
let shop: string;
let categoryId: string;

const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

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
const request = (who: Person, method: string, path: string, body?: unknown) =>
  fetch(`${base}/api/v1/orgs/${path}`, {
    method,
    headers: {
      'content-type': 'application/json',
      origin: 'http://localhost:3000',
      cookie: who.cookie,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
async function api<T>(who: Person, method: string, path: string, body?: unknown) {
  const response = await request(who, method, path, body);
  return { status: response.status, json: (await response.json()) as T };
}
const row = async <T = Record<string, unknown>>(statement: string, ...values: unknown[]) =>
  (await owner.query(statement, values)).rows[0] as T;

const business = async (orgId: string) =>
  (
    await row<{ id: string }>(
      "insert into businesses (organization_id, name, slug) values ($1, 'Prueba', $2) returning id",
      orgId,
      `prueba-${randomBytes(6).toString('hex')}`,
    )
  ).id;

interface Product {
  title: string;
  code?: string;
  status?: string;
  type?: string;
  unit?: string;
  brand?: string;
}
async function listing(businessId: string, orgId: string, product: Product) {
  const { id } = await row<{ id: string }>(
    `insert into listings (organization_id, business_id, listing_type, category_id, external_ref,
       title, slug, status, brand) values ($1, $2, $3, $4, $5, $6, $7, $8, $9) returning id`,
    orgId,
    businessId,
    product.type ?? 'PRODUCT',
    categoryId,
    product.code ?? null,
    product.title,
    `prueba-${randomBytes(6).toString('hex')}`,
    product.status ?? 'DRAFT',
    product.brand ?? null,
  );
  if (product.type !== 'SERVICE') {
    await owner.query(
      `insert into product_offers (organization_id, listing_id, price_type, unit, availability)
       values ($1, $2, 'ON_REQUEST', $3, 'UNKNOWN')`,
      [orgId, id, product.unit ?? 'UNIT'],
    );
  }
  return id;
}

async function upload(who: Person, orgId: string, content: Buffer, contentType = 'text/csv') {
  const { status, json } = await api<Upload>(who, 'POST', `${orgId}/media/uploads`, {
    purpose: 'IMPORT_FILE',
    filename: 'Listado de prueba.csv',
    contentType,
    sizeBytes: content.length,
  });
  expect(status, JSON.stringify(json)).toBe(201);
  const sent = await fetch(json.url, {
    method: 'PUT',
    body: new Uint8Array(content),
    headers: { 'content-type': contentType },
  });
  expect(sent.status).toBe(200);
  return json.id;
}

/** Sube, valida con el worker y devuelve la vista previa. */
async function preview(content: string | Buffer, businessId = shop, who = ana, orgId = orgA) {
  const mediaId = await upload(who, orgId, Buffer.from(content as string));
  const created = await api<ImportJob>(who, 'POST', `${orgId}/imports`, { businessId, mediaId });
  expect(created.status, JSON.stringify(created.json)).toBe(201);
  expect(created.json).toMatchObject({ status: 'UPLOADED', totalRows: 0 });
  expect(await runner.runNext()).toBe(true);
  const { json } = await api<ImportJob>(who, 'GET', `${orgId}/imports/${created.json.id}`);
  return { ...json, mediaId };
}
const rowsOf = async (id: string, query = '') =>
  (await api<ImportRowList>(ana, 'GET', `${orgA}/imports/${id}/rows${query}`)).json;

beforeAll(async () => {
  Logger.overrideLogger(false);
  const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = module.createNestApplication<NestExpressApplication>({ logger: false });
  configureApp(app);
  await app.listen(0, '127.0.0.1');
  base = await app.getUrl();
  db = app.get(DatabaseService);
  runner = app.get(JobRunner);
  validator = app.get(ImportValidator);
  storage = app.get(Storage);
  while (await runner.runNext());
  [orgA, orgB] = [await createOrganization(), await createOrganization()];
  ana = await person(orgA, 'OWNER');
  beto = await person(orgB, 'OWNER');
  employee = await person(orgA, 'EMPLOYEE');
  shop = await business(orgA);
  categoryId = (await row<{ id: string }>("select id from categories where slug = 'pintura'")).id;
});
afterAll(async () => {
  await app?.close();
  await owner.end();
});

describe('vista previa', () => {
  it('95 filas válidas y 5 inválidas, con fila, columna, valor y motivo (CA-03)', async () => {
    const lines = Array.from({ length: 100 }, (_, index) =>
      index % 20 === 7
        ? `C${index};Producto número ${index};Pintura;85,5`
        : `C${index};Producto número ${index};Pintura;$ 85.000`,
    );
    const job = await preview(`codigo;nombre;categoria;precio;costo\n${lines.join('\n')}`);
    expect(job).toMatchObject({
      status: 'READY',
      format: 'CSV',
      fileName: 'Listado de prueba.csv',
      totalRows: 100,
      validRows: 95,
      invalidRows: 5,
      toCreate: 95,
      toUpdate: 0,
      toSkip: 0,
      failureCode: null,
      ignoredColumns: ['costo'],
      repeatedFile: false,
    });
    expect(job.columns).toContainEqual({ column: 'precio', header: 'precio' });

    const invalid = await rowsOf(job.id, '?group=INVALID');
    expect(invalid.items).toHaveLength(5);
    expect(invalid.items[0]).toMatchObject({
      rowNumber: 9,
      status: 'INVALID',
      operation: null,
      errors: [
        { column: 'precio', receivedValue: '85,5', message: expect.stringContaining('85000') },
      ],
    });
    const first = await rowsOf(job.id);
    expect(first.items).toHaveLength(50);
    const second = await rowsOf(job.id, `?cursor=${first.nextCursor}`);
    expect(second.items).toHaveLength(50);
    expect(second.nextCursor).toBeNull();

    // Nada cambió en el catálogo y el archivo ya no está guardado.
    expect(
      await row('select count(*)::int as n from listings where business_id = $1', shop),
    ).toEqual({
      n: 0,
    });
    const media = await row<{ storage_key: string; visibility: string }>(
      'select storage_key, visibility from media_assets where id = $1',
      job.mediaId,
    );
    expect(media.visibility).toBe('PRIVATE');
    expect(await storage.readPrivate(media.storage_key, 100_000)).toBeNull();
    expect((await api<ImportList>(ana, 'GET', `${orgA}/imports`)).json.items[0]!.id).toBe(job.id);
  });

  it('compara con el catálogo: actualiza por código y omite lo parecido', async () => {
    const target = await business(orgA);
    const other = await business(orgA);
    const known = await listing(target, orgA, { title: 'Brocha fina', code: ' ab-1 ' });
    await listing(target, orgA, { title: 'Vieja', code: 'OLD', status: 'ARCHIVED' });
    await listing(target, orgA, { title: 'Pintura a domicilio', code: 'S1', type: 'SERVICE' });
    await listing(target, orgA, { title: 'Rodillo de Espuma', brand: 'Marca X' });
    await listing(target, orgA, { title: 'Lija gruesa', unit: 'BOX' });
    await listing(other, orgA, { title: 'Espátula ancha', code: 'E1' });
    const job = await preview(
      [
        'codigo;nombre;categoria;marca;unidad',
        'AB-1;;;;',
        'old;Otra cosa;Pintura;;',
        's1;Otra cosa;Pintura;;',
        'N1;RODILLOS de espuma;pintura;marca x;',
        ';Rodillo de espuma;pintura;marca y;',
        ';Lija gruesa;pintura;;unidad',
        ';Brocha fina;pintura;;',
        'E1;Espátula ancha;pintura;;',
      ].join('\n'),
      target,
    );
    expect(job).toMatchObject({ toCreate: 3, toUpdate: 1, toSkip: 3, invalidRows: 1 });
    const { items } = await rowsOf(job.id);
    expect(items.map((item) => item.skipReason ?? item.operation)).toEqual([
      'UPDATE',
      'ARCHIVED_LISTING',
      null,
      'POSSIBLE_DUPLICATE',
      'CREATE',
      'CREATE',
      'POSSIBLE_DUPLICATE',
      'CREATE',
    ]);
    expect(items[0]!.listingId).toBe(known);
  });

  it('lee la plantilla de Excel que entrega la API', async () => {
    const response = await request(ana, 'GET', `${orgA}/imports/template.xlsx`);
    expect(response.status).toBe(200);
    expect(response.headers.get('content-disposition')).toContain('plantilla-productos.xlsx');
    const mediaId = await upload(ana, orgA, Buffer.from(await response.arrayBuffer()), XLSX_TYPE);
    const { json } = await api<ImportJob>(ana, 'POST', `${orgA}/imports`, {
      businessId: shop,
      mediaId,
    });
    await runner.runNext();
    // Reconoce todas las columnas; solo le faltan productos.
    expect((await api(ana, 'GET', `${orgA}/imports/${json.id}`)).json).toMatchObject({
      status: 'FAILED',
      failureCode: 'EMPTY',
      format: 'XLSX',
      columns: { length: 10 },
    });
    const csv = await request(ana, 'GET', `${orgA}/imports/template.csv`);
    expect(await csv.text()).toContain('codigo;nombre;');
  });

  it('un archivo inservible termina con su motivo y sin reintentos', async () => {
    expect(await preview('cosa;valor\nA;1')).toMatchObject({
      status: 'FAILED',
      failureCode: 'MISSING_COLUMNS',
      notices: ['Títulos que encontramos: cosa, valor.'],
    });
    const invalid = await preview('nombre;categoria\nUno;Pintura');
    expect(invalid).toMatchObject({
      status: 'FAILED',
      failureCode: 'NO_VALID_ROWS',
      invalidRows: 1,
    });
    expect((await rowsOf(invalid.id)).items).toHaveLength(1);
  });

  it('valida 2.000 filas en mucho menos de 2 minutos (RNF-10)', async () => {
    const lines = Array.from(
      { length: 2000 },
      (_, index) => `R${index};Producto de prueba ${index};Pintura;${index + 1}`,
    );
    const started = Date.now();
    const job = await preview(`codigo;nombre;categoria;precio\n${lines.join('\n')}`);
    expect(job).toMatchObject({ status: 'READY', validRows: 2000 });
    expect(Date.now() - started).toBeLessThan(15_000);
  });

  it('avisa si el negocio ya importó el mismo archivo', async () => {
    const csv = 'nombre;categoria\nProducto repetido;Pintura';
    const first = await preview(csv);
    await owner.query("update import_jobs set status = 'COMPLETED' where id = $1", [first.id]);
    expect((await preview(csv)).repeatedFile).toBe(true);
    expect((await preview(csv, await business(orgA))).repeatedFile).toBe(false);
  });
});

describe('reintentos y limpieza', () => {
  it('repetir la tarea no duplica filas', async () => {
    const mediaId = await upload(ana, orgA, Buffer.from('nombre;categoria\nBrocha fina;Pintura'));
    const { json } = await api<ImportJob>(ana, 'POST', `${orgA}/imports`, {
      businessId: shop,
      mediaId,
    });
    const job = await row<{ id: string }>(
      "update jobs set status = 'RUNNING' where subject_id = $1 returning id",
      json.id,
    );
    const run = () =>
      validator.validate(
        { id: job.id, type: 'imports.validate', payload: {}, attempt: 1 },
        new AbortController().signal,
      );
    await run();
    await run();
    expect((await rowsOf(json.id)).items).toHaveLength(1);
    await owner.query("update jobs set status = 'SUCCEEDED' where id = $1", [job.id]);
  });

  it('un archivo que nunca llegó no se queda esperando', async () => {
    const { json } = await api<Upload>(ana, 'POST', `${orgA}/media/uploads`, {
      purpose: 'IMPORT_FILE',
      filename: 'a.csv',
      contentType: 'text/csv',
      sizeBytes: 10,
    });
    const created = await api<ImportJob>(ana, 'POST', `${orgA}/imports`, {
      businessId: shop,
      mediaId: json.id,
    });
    await runner.runNext();
    const { json: job } = await api<ImportJob>(ana, 'GET', `${orgA}/imports/${created.json.id}`);
    expect(job).toMatchObject({ status: 'FAILED', failureCode: 'FILE_MISSING' });
  });

  it('cancela a los 7 días, cierra las que agotaron intentos y borra filas a los 90', async () => {
    const csv = 'nombre;categoria\nBrocha fina;Pintura\nUno;Pintura';
    const [recent, forgotten, old, dead] = [
      await preview(csv),
      await preview(csv),
      await preview(csv),
      await preview(csv),
    ];
    await owner.query('alter table import_jobs disable trigger import_jobs_updated_at');
    await owner.query(
      "update import_jobs set updated_at = now() - interval '8 days' where id = $1",
      [forgotten.id],
    );
    await owner.query('alter table import_jobs enable trigger import_jobs_updated_at');
    await owner.query(
      "update import_jobs set status = 'COMPLETED', finished_at = now() - interval '91 days' where id = $1",
      [old.id],
    );
    await owner.query("update import_jobs set status = 'VALIDATING' where id = $1", [dead.id]);
    await owner.query("update jobs set status = 'DEAD' where subject_id = $1", [dead.id]);

    await validator.clean();
    const status = async (id: string) =>
      (await api<ImportJob>(ana, 'GET', `${orgA}/imports/${id}`)).json;
    expect(await status(recent.id)).toMatchObject({ status: 'READY' });
    expect(await status(forgotten.id)).toMatchObject({ status: 'CANCELLED' });
    expect(await status(dead.id)).toMatchObject({
      status: 'FAILED',
      failureCode: 'PROCESSING_FAILED',
    });
    // Quedan los totales, sin el contenido.
    expect(await status(old.id)).toMatchObject({ status: 'COMPLETED', totalRows: 2, toCreate: 0 });
    expect((await rowsOf(old.id)).items).toEqual([]);
    expect(
      await row('select count(*)::int as n from import_errors where import_job_id = $1', old.id),
    ).toEqual({ n: 0 });
  });

  it('borrar el registro del archivo conserva la importación', async () => {
    const job = await preview('nombre;categoria\nBrocha fina;Pintura');
    await owner.query('delete from media_assets where id = $1', [job.mediaId]);
    expect((await api(ana, 'GET', `${orgA}/imports/${job.id}`)).status).toBe(200);
  });
});

describe('permisos', () => {
  it('solo quien puede importar de esa organización', async () => {
    const job = await preview('nombre;categoria\nBrocha fina;Pintura');
    for (const [who, org, status] of [
      [employee, orgA, 403],
      [beto, orgA, 404],
      [beto, orgB, 404],
    ] as const) {
      for (const [method, path] of [
        ['GET', `/${job.id}`],
        ['GET', `/${job.id}/rows`],
        ['POST', `/${job.id}/cancel`],
      ] as const) {
        expect((await api(who, method, `${org}/imports${path}`)).status).toBe(status);
      }
    }
    expect((await api(employee, 'GET', `${orgA}/imports`)).status).toBe(403);
    expect((await api(employee, 'GET', `${orgA}/imports/template.csv`)).status).toBe(403);
    expect(
      (
        await api(employee, 'POST', `${orgA}/media/uploads`, {
          purpose: 'IMPORT_FILE',
          filename: 'a.csv',
          contentType: 'text/csv',
          sizeBytes: 10,
        })
      ).status,
    ).toBe(403);

    // La base lo impide aunque la API fallara.
    const ids = (userId: string, orgId: string) =>
      db.asOrganization(
        userId,
        orgId,
        async (tx) => (await tx.execute(sql`select id from import_job_rows`)).rows.length,
      );
    expect(await ids(ana.id, orgA)).toBeGreaterThan(0);
    expect(await ids(employee.id, orgA)).toBe(0);
    expect(await ids(beto.id, orgB)).toBe(0);
  });

  it('no usa el negocio ni el archivo de otra organización, ni dos veces el mismo', async () => {
    const mediaId = await upload(ana, orgA, Buffer.from('nombre;categoria\nBrocha fina;Pintura'));
    const foreign = await business(orgB);
    const create = (who: Person, org: string, businessId: string) =>
      api(who, 'POST', `${org}/imports`, { businessId, mediaId });
    expect((await create(ana, orgA, foreign)).status).toBe(400);
    expect((await create(beto, orgB, foreign)).status).toBe(400);
    expect((await create(ana, orgA, shop)).status).toBe(201);
    expect((await create(ana, orgA, shop)).status).toBe(400);
    // Un listado no pasa por el procesamiento de imágenes.
    const other = await upload(ana, orgA, Buffer.from('a'));
    expect((await api(ana, 'POST', `${orgA}/media/${other}/complete`)).status).toBe(404);
    while (await runner.runNext());
  });

  it('descartar solo sirve una vez y solo con la vista previa lista', async () => {
    const job = await preview('nombre;categoria\nBrocha fina;Pintura');
    const cancel = () => api(ana, 'POST', `${orgA}/imports/${job.id}/cancel`);
    expect((await cancel()).json).toMatchObject({ status: 'CANCELLED' });
    expect((await cancel()).status).toBe(409);
  });

  it('el worker no lee ninguna tabla de importación', async () => {
    await expect(
      db.asQueue((tx) => tx.execute(sql`select id from import_jobs`)),
    ).rejects.toMatchObject({ cause: { code: '42501' } });
    // Sin tarea activa, sus funciones no entregan nada.
    const { rows } = await db.asQueue((tx) => tx.execute(sql`select app.start_import() as r`));
    expect(rows[0]).toEqual({ r: null });
  });
});
