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

  it('un emoji en el corte de un texto largo no impide guardar la vista previa', async () => {
    // El corte del valor recibido, a los 200 caracteres, cae en medio del emoji.
    const long = `${'a'.repeat(199)}😀${'b'.repeat(50)}`;
    const job = await preview(
      `nombre;categoria;precio;${'t'.repeat(99)}😀\n${long};Pintura;900\nCodo 😀 fino;Pintura;${long}\nCodo fino;Pintura;`,
    );
    expect(job).toMatchObject({ status: 'READY', validRows: 1, invalidRows: 2 });
    const { items } = await rowsOf(job.id, '?group=INVALID');
    expect(items[0]!.errors[0]).toMatchObject({ column: 'nombre' });
    // Una celda enorme no se guarda completa.
    expect(items[1]!.values.precio!.length).toBe(200);
  });

  it('un archivo hostil termina con su motivo y el worker sigue', async () => {
    for (const content of [
      Buffer.from('MZ\0\0 programa'),
      Buffer.from('PK\u0003\u0004 no es un zip'),
      Buffer.from('%PDF-1.7\nnombre\0'),
    ]) {
      expect(await preview(content)).toMatchObject({ status: 'FAILED', failureCode: 'UNREADABLE' });
    }
    const text = "'); drop table listings; -- <script>alert(1)</script>";
    const job = await preview(`nombre;categoria\n${text};Pintura`);
    // El «;» del texto separa columnas: se guarda como texto y nada se ejecuta.
    expect(job.totalRows).toBe(1);
    expect((await rowsOf(job.id)).items[0]!.values.nombre).toBe("')");
    expect((await owner.query('select 1 from listings limit 1')).rowCount).toBe(1);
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
    await owner.query(
      "update import_jobs set status = 'COMPLETED', confirmed_by = created_by, confirmed_at = now() where id = $1",
      [first.id],
    );
    expect((await preview(csv)).repeatedFile).toBe(true);
    expect((await preview(csv, await business(orgA))).repeatedFile).toBe(false);
  });
});

/** Otro nombre para poder reemplazar a quien la crea: hay un máximo de importaciones por hora. */
const previewAs = preview;

describe('importar', () => {
  let rita: Person;
  beforeAll(async () => {
    rita = await person(orgA, 'ADMIN');
  });
  const preview = (csv: string, target: string, who = rita, org = orgA) =>
    previewAs(csv, target, who, org);

  interface Saved {
    title: string;
    external_ref: string | null;
    status: string;
    brand: string | null;
    price_type: string;
    price_amount: string | null;
    unit: string;
    availability: string;
  }
  const catalog = async (businessId: string): Promise<Saved[]> =>
    (
      await owner.query(
        `select l.title, l.external_ref, l.status, l.brand, o.price_type, o.price_amount, o.unit,
           o.availability from listings l join product_offers o on o.listing_id = l.id
         where l.business_id = $1 order by l.created_at, l.id`,
        [businessId],
      )
    ).rows;
  const confirm = (id: string, options: object = {}, who = ana, org = orgA) =>
    api<ImportJob>(who, 'POST', `${org}/imports/${id}/confirm`, {
      publish: false,
      duplicates: 'SKIP_DUPLICATES',
      ...options,
    });
  const drain = async () => {
    while (await runner.runNext());
  };
  async function run(id: string, options?: object) {
    const { status, json } = await confirm(id, options);
    expect(status, JSON.stringify(json)).toBe(200);
    expect(json.status).toBe('IMPORTING');
    await drain();
    return (await api<ImportJob>(ana, 'GET', `${orgA}/imports/${id}`)).json;
  }

  it('importa 95, informa 5 errores y repetirlo no duplica (CA-03)', async () => {
    const target = await business(orgA);
    const lines = Array.from({ length: 100 }, (_, index) => {
      const code = index % 2 ? '' : `C${index}`;
      return index % 20 === 7
        ? `;=Producto ${index};Pintura;-85,5`
        : `${code};Producto número ${index};Pintura;85.000`;
    });
    const csv = `codigo;nombre;categoria;precio\n${lines.join('\n')}`;
    const job = await run((await preview(csv, target)).id);
    expect(job).toMatchObject({
      status: 'COMPLETED_WITH_ERRORS',
      importedRows: 95,
      failedRows: 0,
      invalidRows: 5,
      toCreate: 95,
      toSkip: 0,
    });
    const saved = await catalog(target);
    expect(saved).toHaveLength(95);
    expect(saved[0]).toEqual({
      title: 'Producto número 0',
      external_ref: 'C0',
      status: 'DRAFT',
      brand: null,
      price_type: 'FIXED',
      price_amount: '85000.00',
      unit: 'UNIT',
      availability: 'UNKNOWN',
    });

    const response = await request(ana, 'GET', `${orgA}/imports/${job.id}/errors.csv`);
    expect(response.headers.get('content-disposition')).toContain('attachment');
    const report = (await response.text()).trim().split('\r\n');
    expect(report).toHaveLength(6);
    // Una celda ajena no se ejecuta como fórmula al abrirla.
    expect(report[1]).toMatch(/^9;;'=Producto 7;precio;'-85,5;No es claro/);

    const again = await preview(csv, target);
    expect(again).toMatchObject({ repeatedFile: true, toCreate: 0, toUpdate: 50, toSkip: 45 });
    expect(await run(again.id)).toMatchObject({ importedRows: 50, toSkip: 45 });
    expect(await catalog(target)).toHaveLength(95);
    // Si lo elige, sí se crean de nuevo las que no tienen código.
    const all = await run((await preview(csv, target)).id, { duplicates: 'CREATE_ALL' });
    expect(all).toMatchObject({ importedRows: 95, toCreate: 45, toUpdate: 50, toSkip: 0 });
    expect(await catalog(target)).toHaveLength(140);
  });

  it('actualiza solo lo informado y no cambia el estado', async () => {
    const target = await business(orgA);
    const id = await listing(target, orgA, {
      title: 'Brocha fina',
      code: 'A1',
      brand: 'Marca X',
      status: 'PAUSED',
    });
    await listing(target, orgA, { title: 'Rodillo', code: 'A2', unit: 'BOX' });
    const before = await row<{ last_confirmed_at: Date }>(
      "update listings set last_confirmed_at = now() - interval '9 days' where id = $1 returning last_confirmed_at",
      id,
    );
    await run(
      (
        await preview(
          'codigo;nombre;precio;disponibilidad\na1;;1200;\nA2;Rodillo grande;;agotado',
          target,
        )
      ).id,
    );
    expect(await catalog(target)).toEqual([
      expect.objectContaining({
        title: 'Brocha fina',
        brand: 'Marca X',
        status: 'PAUSED',
        price_type: 'FIXED',
        price_amount: '1200.00',
        availability: 'UNKNOWN',
      }),
      expect.objectContaining({
        title: 'Rodillo grande',
        unit: 'BOX',
        price_type: 'ON_REQUEST',
        availability: 'OUT_OF_STOCK',
      }),
    ]);
    const after = await row<{ last_confirmed_at: Date }>(
      'select last_confirmed_at from listings where id = $1',
      id,
    );
    expect(after.last_confirmed_at.getTime()).toBeGreaterThan(before.last_confirmed_at.getTime());
    // Conserva «desde» y admite quitar el precio.
    const step = async (line: string) => {
      await run((await preview(`codigo;tipo_precio;precio\n${line}`, target)).id);
      const [first] = await catalog(target);
      return [first!.price_type, first!.price_amount];
    };
    expect(await step('A1;desde;1300')).toEqual(['FROM', '1300.00']);
    expect(await step('A1;;1400')).toEqual(['FROM', '1400.00']);
    expect(await step('A1;a consultar;')).toEqual(['ON_REQUEST', null]);
  });

  it('compara de nuevo con lo que cambió después de la vista previa', async () => {
    const target = await business(orgA);
    const renamed = await listing(target, orgA, { title: 'Código que cambia', code: 'OLD' });
    const job = await preview(
      [
        'codigo;nombre;categoria',
        'OLD;;',
        ';Brocha fina;Pintura',
        'N1;Rodillo nuevo;Pintura',
        'N2;Lija gruesa;Pintura',
        ';Espátula ancha;Pintura',
      ].join('\n'),
      target,
    );
    expect(job).toMatchObject({ toCreate: 4, toUpdate: 1 });
    await owner.query("update listings set external_ref = 'NEW' where id = $1", [renamed]);
    await listing(target, orgA, { title: 'Brocha fina' });
    await listing(target, orgA, { title: 'Otro nombre', code: 'n1' });
    await listing(target, orgA, { title: 'Archivada', code: 'N2', status: 'ARCHIVED' });
    expect(await run(job.id)).toMatchObject({
      status: 'COMPLETED_WITH_ERRORS',
      importedRows: 2,
      failedRows: 1,
      toCreate: 1,
      toUpdate: 1,
      toSkip: 2,
    });
    const { items } = await rowsOf(job.id);
    expect(items.map((item) => item.skipReason ?? item.status)).toEqual([
      'FAILED',
      'POSSIBLE_DUPLICATE',
      'IMPORTED',
      'ARCHIVED_LISTING',
      'IMPORTED',
    ]);
    expect((await rowsOf(job.id, '?group=INVALID')).items[0]!.errors[0]!.message).toContain(
      'ya no existe',
    );
  });

  it('un reintento sigue donde quedó, aunque dos workers coincidan', async () => {
    const target = await business(orgA);
    const lines = Array.from({ length: 250 }, (_, index) => `Producto sin código ${index};Pintura`);
    const job = await preview(`nombre;categoria\n${lines.join('\n')}`, target);
    await confirm(job.id, { duplicates: 'CREATE_ALL' });
    const { id } = await row<{ id: string }>(
      "update jobs set status = 'RUNNING' where subject_id = $1 and type = 'imports.run' returning id",
      job.id,
    );
    const task = { id, type: 'imports.run', payload: {}, attempt: 1 };
    // Se interrumpe después del primer bloque.
    const stop = new AbortController();
    const original = db.asJob.bind(db);
    db.asJob = async (jobId, work) => {
      const result = await original(jobId, work);
      stop.abort();
      return result;
    };
    await expect(validator.importRows(task, stop.signal)).rejects.toThrow();
    db.asJob = original;
    expect(await catalog(target)).toHaveLength(100);
    expect((await api(ana, 'GET', `${orgA}/imports/${job.id}`)).json).toMatchObject({
      status: 'IMPORTING',
      importedRows: 100,
    });
    const signal = new AbortController().signal;
    await Promise.all([validator.importRows(task, signal), validator.importRows(task, signal)]);
    await validator.importRows(task, signal);
    expect(await catalog(target)).toHaveLength(250);
    expect((await api(ana, 'GET', `${orgA}/imports/${job.id}`)).json).toMatchObject({
      status: 'COMPLETED',
      importedRows: 250,
    });
    await owner.query("update jobs set status = 'SUCCEEDED' where id = $1", [id]);
  });

  it('publica con las reglas de siempre y deja en borrador lo que supera el límite', async () => {
    const org = await createOrganization();
    const boss = await person(org, 'OWNER');
    const target = await business(org);
    const csv =
      'nombre;categoria\nBrocha fina;Pintura\nVer www.ejemplo.com;Pintura\nRodillo nuevo;Pintura\nLija gruesa;Pintura';
    const job = await preview(csv, target, boss, org);
    expect((await confirm(job.id, { publish: true }, boss, org)).status).toBe(409);
    await owner.query(
      'update organizations set owner_accepted_at = now(), listing_limit = 3 where id = $1',
      [org],
    );
    await owner.query("update businesses set status = 'ACTIVE' where id = $1", [target]);
    expect((await confirm(job.id, { publish: true }, boss, org)).status).toBe(200);
    await drain();
    expect((await catalog(target)).map((item) => item.status)).toEqual([
      'PUBLISHED',
      'PENDING_REVIEW',
      'PUBLISHED',
      'DRAFT',
    ]);
    expect((await api(boss, 'GET', `${org}/imports/${job.id}`)).json).toMatchObject({
      status: 'COMPLETED',
      importedRows: 4,
      notPublished: 1,
    });
    // Repetir el archivo no crea nada, aunque una siga en borrador.
    const update = await preview(csv, target, boss, org);
    expect(update).toMatchObject({ toSkip: 4, possibleDuplicates: 4 });
  });

  it('importa 2.000 filas y las publica dentro del tiempo de una tarea', async () => {
    const org = await createOrganization();
    const boss = await person(org, 'OWNER');
    const target = await business(org);
    await owner.query(
      'update organizations set owner_accepted_at = now(), listing_limit = 5000 where id = $1',
      [org],
    );
    const lines = Array.from({ length: 2000 }, (_, index) => `Producto grande ${index};Pintura`);
    const job = await preview(`nombre;categoria\n${lines.join('\n')}`, target, boss, org);
    await confirm(job.id, { publish: true }, boss, org);
    const started = Date.now();
    expect(await runner.runNext()).toBe(true);
    const seconds = (Date.now() - started) / 1000;
    expect((await api(boss, 'GET', `${org}/imports/${job.id}`)).json).toMatchObject({
      status: 'COMPLETED',
      importedRows: 2000,
      notPublished: 0,
    });
    process.stdout.write(`2.000 filas importadas en ${seconds} s\n`);
    expect(seconds).toBeLessThan(100);
  }, 120_000);

  it('una sola a la vez por negocio', async () => {
    const target = await business(orgA);
    const [first, second] = [
      await preview('nombre;categoria\nBrocha fina;Pintura', target),
      await preview('nombre;categoria\nRodillo nuevo;Pintura', target),
    ];
    const results = await Promise.all([confirm(first.id), confirm(second.id)]);
    expect(results.map(({ status }) => status).sort()).toEqual([200, 409]);
    await drain();
    expect(await catalog(target)).toHaveLength(1);
  });

  it('se detiene si quien confirmó perdió el acceso o el negocio se archivó', async () => {
    const admin = await person(orgA, 'ADMIN');
    const target = await business(orgA);
    const csv = 'nombre;categoria\nBrocha fina;Pintura';
    const first = await preview(csv, target, admin);
    await confirm(first.id, {}, admin);
    await owner.query("update memberships set status = 'REVOKED' where user_id = $1", [admin.id]);
    await drain();
    const state = async (id: string) =>
      (await api<ImportJob>(ana, 'GET', `${orgA}/imports/${id}`)).json;
    expect(await state(first.id)).toMatchObject({
      status: 'FAILED',
      failureCode: 'PERMISSION_LOST',
    });
    const second = await preview(csv, target);
    await confirm(second.id);
    await owner.query("update businesses set status = 'ARCHIVED' where id = $1", [target]);
    await drain();
    expect(await state(second.id)).toMatchObject({
      status: 'FAILED',
      failureCode: 'BUSINESS_ARCHIVED',
    });
    expect(await catalog(target)).toEqual([]);
  });

  it('confirmar exige el permiso y una vista previa lista', async () => {
    const job = await preview('nombre;categoria\nBrocha fina;Pintura', await business(orgA));
    expect((await confirm(job.id, {}, employee)).status).toBe(403);
    expect((await confirm(job.id, {}, beto, orgB)).status).toBe(404);
    expect((await confirm(job.id, { duplicates: 'OTRA' })).status).toBe(400);
    expect((await request(beto, 'GET', `${orgB}/imports/${job.id}/errors.csv`)).status).toBe(404);
    await run(job.id);
    expect((await confirm(job.id)).status).toBe(409);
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
      "update import_jobs set status = 'COMPLETED', confirmed_by = created_by, confirmed_at = now(), finished_at = now() - interval '91 days' where id = $1",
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
