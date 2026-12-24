import { randomBytes } from 'node:crypto';
import { searchResultsSchema, type SearchResults, type Synonym } from '@marketplace/contracts';
import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { DatabaseService } from '../src/database/database.service.js';
import { hashToken } from '../src/modules/auth/index.js';
import { JobRunner } from '../src/modules/jobs/index.js';
import { createJob, createOrganization, createUser, owner } from './isolation/fixtures.js';
import { CATALOG, QUERIES, type Item } from './search-queries.js';

let app: NestExpressApplication;
let base: string;
let db: DatabaseService;
let runner: JobRunner;
let org: string;
let shop: string;
let technician: string;
let radius: string;
const cookies: Record<'platform' | 'other', string> = { platform: '', other: '' };

const one = async (query: string, values: unknown[] = []) =>
  (await owner.query(query, values)).rows[0];
const idOf = async (table: string, slug: string) =>
  (await one(`select id from ${table} where slug = $1`, [slug])).id as string;
const neiva = "(select id from cities where slug = 'neiva')";
const barrio = `(select id from neighborhoods where slug = 'altico' and city_id = ${neiva})`;

async function createBusiness(status = 'ACTIVE') {
  const slug = `negocio-${randomBytes(6).toString('hex')}`;
  const { id } = await one(
    `insert into businesses (organization_id, name, slug, status)
     values ($1, 'Negocio', $2, $3) returning id`,
    [org, slug, status],
  );
  return id as string;
}
/** Quien no indica precio deja «a consultar». */
async function add(item: Item): Promise<string> {
  const client = await owner.connect();
  try {
    await client.query('begin');
    const { rows } = await client.query(
      `insert into listings (organization_id, business_id, listing_type, category_id, title, slug,
         brand, model_reference, description, status)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) returning id`,
      [
        org,
        item.business ?? (item.service ? technician : shop),
        item.service ? 'SERVICE' : 'PRODUCT',
        await idOf('categories', item.category),
        item.title,
        item.slug,
        item.brand ?? null,
        item.model ?? null,
        item.description ?? null,
        item.status ?? 'PUBLISHED',
      ],
    );
    const { id } = rows[0];
    const price = item.price ?? null;
    if (item.service) {
      await client.query(
        `insert into service_offers (organization_id, listing_id, service_type_id, pricing_model, price_amount)
         values ($1, $2, $3, $4, $5)`,
        [org, id, await idOf('service_types', item.service), price ? 'FIXED' : 'QUOTE', price],
      );
    } else {
      await client.query(
        `insert into product_offers (organization_id, listing_id, price_type, price_amount, unit, availability)
         values ($1, $2, $3, $4, 'UNIT', $5)`,
        [org, id, price ? 'FIXED' : 'ON_REQUEST', price, item.availability ?? 'IN_STOCK'],
      );
    }
    await client.query('commit');
    return id;
  } finally {
    client.release();
  }
}
/** Procesa todas las tareas pendientes, como el worker. */
async function work() {
  while (await runner.runNext());
}
async function search(q: string, filters: Record<string, string> = {}) {
  const query = new URLSearchParams({ q, city: 'neiva', ...filters });
  const response = await fetch(`${base}/api/v1/public/search?${query}`);
  return { status: response.status, json: (await response.json()) as SearchResults };
}
const find = async (q: string, filters: Record<string, string> = {}) => {
  const { status, json } = await search(q, filters);
  expect(status, JSON.stringify(json)).toBe(200);
  return json.items.map(({ slug }) => slug);
};
async function admin(method: string, path = '', body?: object, who = cookies.platform) {
  const response = await fetch(`${base}/api/v1/admin/synonyms${path}`, {
    method,
    headers: { 'content-type': 'application/json', origin: 'http://localhost:3000', cookie: who },
    ...(body && { body: JSON.stringify(body) }),
  });
  const text = await response.text();
  return {
    status: response.status,
    json: (text ? JSON.parse(text) : null) as { items: Synonym[]; detail?: string } | null,
  };
}

beforeAll(async () => {
  Logger.overrideLogger(false);
  const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = module.createNestApplication<NestExpressApplication>({ logger: false });
  configureApp(app);
  await app.listen(0, '127.0.0.1');
  base = await app.getUrl();
  db = app.get(DatabaseService);
  runner = app.get(JobRunner);
  // Las publicaciones de otras pruebas no deben cambiar el orden ni los parecidos de estas.
  await owner.query("update businesses set status = 'SUSPENDED' where status = 'ACTIVE'");
  await owner
    .query("update jobs set status = 'CANCELLED' where status = 'QUEUED'")
    .catch(() => owner.query("delete from jobs where status = 'QUEUED'"));

  org = await createOrganization();
  [shop, technician, radius] = [
    await createBusiness(),
    await createBusiness(),
    await createBusiness(),
  ];
  const { id: branch } = await one(
    "insert into branches (organization_id, business_id, name) values ($1, $2, 'Sede') returning id",
    [org, shop],
  );
  await owner.query(
    `insert into business_locations (organization_id, business_id, branch_id, city_id, neighborhood_id, visibility)
     values ($1, $2, $3, ${neiva}, ${barrio}, 'APPROXIMATE')`,
    [org, shop, branch],
  );
  await owner.query(
    `insert into service_coverage_areas (organization_id, business_id, area_type, city_id)
     values ($1, $2, 'CITY', ${neiva})`,
    [org, technician],
  );
  await owner.query(
    `insert into service_coverage_areas (organization_id, business_id, area_type, city_id, center, radius_m)
     values ($1, $2, 'RADIUS', ${neiva}, st_setsrid(st_makepoint(-75.28, 2.92), 4326)::geography, 5000)`,
    [org, radius],
  );
  for (const item of CATALOG) await add(item);
  await work();

  for (const role of ['platform', 'other'] as const) {
    const id = await createUser();
    if (role === 'platform') {
      await owner.query('insert into platform_admins (user_id) values ($1)', [id]);
    }
    const token = randomBytes(32).toString('base64url');
    await owner.query(
      `insert into sessions (user_id, token_hash, expires_at, two_factor_verified_at)
       values ($1, $2, now() + interval '1 hour', now())`,
      [id, hashToken(token)],
    );
    cookies[role] = `session=${token}`;
  }
}, 30_000);
afterAll(async () => {
  await app?.close();
  await owner.end();
});

describe('encontrar', () => {
  it('cumple CA-01: error de escritura y sinónimo a la vez', async () => {
    expect((await find('cuchiya ventilador samurai'))[0]).toBe('aspa-samurai');
  });

  it.each(QUERIES)('«$query» encuentra $listing', async ({ query, listing, position }) => {
    const found = await find(query);
    if (position === 'FIRST') expect(found[0]).toBe(listing);
    else expect(found).toContain(listing);
  });

  it('una medida no se confunde con otra', async () => {
    expect(await find('tubo 1/2')).toEqual(['tubo-media']);
    expect(await find('aspa 16')).toEqual([]);
  });

  it.each([
    'zapatos deportivos',
    'de para la',
    '???',
    "'; drop table listings; --",
    '<->',
    'a & | !',
  ])('«%s» no encuentra nada ni falla', async (query) => {
    expect(await find(query)).toEqual([]);
  });

  it('entrega tarjetas públicas, sin identificadores ni puntajes', async () => {
    const { json } = await search('aspa samurai');
    expect(searchResultsSchema.safeParse(json).error).toBeUndefined();
    expect(json.items[0]).toEqual({
      slug: 'aspa-samurai',
      type: 'PRODUCT',
      title: 'Aspa para ventilador Samurai 18"',
      cover: null,
      priceType: 'FIXED',
      priceAmount: 18_000,
      availability: 'IN_STOCK',
      business: { name: 'Negocio', slug: expect.any(String), verified: false },
    });
  });

  it('a igual texto, lo disponible va antes que lo agotado', async () => {
    await add({
      slug: 'taladro-agotado',
      title: 'Taladro percutor',
      category: 'pintura',
      availability: 'OUT_OF_STOCK',
    });
    await add({ slug: 'taladro-hay', title: 'Taladro percutor', category: 'pintura' });
    await add({
      slug: 'taladro-agotado-2',
      title: 'Taladro percutor',
      category: 'pintura',
      availability: 'OUT_OF_STOCK',
    });
    await work();
    expect((await find('taladro'))[0]).toBe('taladro-hay');
  });
});

describe('filtrar', () => {
  it.each<[string, Record<string, string>, string[]]>([
    ['ventilador', { maxPrice: '20000' }, ['aspa-samurai']],
    ['ventilador', { minPrice: '20000' }, ['motor-ventilador']],
    ['ventilador', { availability: 'ON_REQUEST' }, ['motor-ventilador']],
    ['ventilador', { type: 'SERVICE' }, []],
    ['destape', { type: 'SERVICE' }, ['destape']],
    ['ventilador', { category: 'pintura' }, []],
    ['esmalte', { category: 'ferreterias-y-repuestos' }, ['esmalte']],
    ['esmalte', { category: 'pintura' }, ['esmalte']],
    // A consultar: sin precio no entra en un filtro de precio.
    ['esmalte', { maxPrice: '999999' }, []],
    // Uno está en el barrio y el otro atiende toda la ciudad.
    ['esmalte', { neighborhood: 'altico' }, ['esmalte']],
    ['destape', { neighborhood: 'altico' }, ['destape']],
    ['esmalte', { neighborhood: 'canaima' }, []],
    ['esmalte', { city: 'medellin' }, []],
  ])('«%s» con %o', async (query, options, expected) => {
    expect((await find(query, options)).sort()).toEqual([...expected].sort());
  });

  it('un radio de cobertura no revela si llega a un barrio', async () => {
    await add({
      slug: 'nevera-radio',
      title: 'Arreglo de neveras',
      category: 'plomeria',
      service: 'destape-de-canerias',
      business: radius,
    });
    await work();
    expect(await find('neveras')).toEqual(['nevera-radio']);
    expect(await find('neveras', { neighborhood: 'altico' })).toEqual([]);
  });

  it('pagina sin repetir ni omitir, también con puntajes iguales', async () => {
    const saved: string[] = [];
    for (let index = 0; index < 30; index++) {
      const slug = `bombillo-${index}`;
      saved.push(slug);
      await add({ slug, title: 'Bombillo led', category: 'pintura', price: 5_000 });
    }
    await work();
    const first = await search('bombillo');
    const second = await search('bombillo', { cursor: first.json.nextCursor! });
    expect(first.json.items).toHaveLength(24);
    expect(second.json.nextCursor).toBeNull();
    const all = [...first.json.items, ...second.json.items].map(({ slug }) => slug);
    expect(all.sort()).toEqual(saved.sort());
  });

  it.each<[string, Record<string, string>]>([
    ['', {}],
    [' ', {}],
    ['x'.repeat(101), {}],
    ['x', { cursor: '1' }],
    ['x', { minPrice: '-1' }],
    ['x', { type: 'OTRO' }],
    ['x', { sort: 'precio' }],
  ])('rechaza «%s» con %o', async (query, options) => {
    expect((await search(query, options)).status).toBe(400);
  });
});

describe('ubicación y sedes', () => {
  async function shopWith(visibility: string, title: string, sites = ['altico']) {
    const business = await createBusiness();
    for (const [index, site] of sites.entries()) {
      const { id: branch } = await one(
        'insert into branches (organization_id, business_id, name) values ($1, $2, $3) returning id',
        [org, business, `Sede ${index}`],
      );
      await owner.query(
        `insert into business_locations (organization_id, business_id, branch_id, city_id,
           neighborhood_id, address, address_notes, position, visibility)
         values ($1, $2, $3, ${neiva},
           (select id from neighborhoods where slug = $4 and city_id = ${neiva}),
           'Dirección reservada 123', 'Nota reservada',
           st_setsrid(st_makepoint(-75.28942, 2.92735), 4326)::geography, $5)`,
        [org, business, branch, site, visibility],
      );
    }
    const slug = `sede-${randomBytes(4).toString('hex')}`;
    await add({ slug, title, category: 'pintura', business });
    await work();
    return slug;
  }

  it('una sede oculta se encuentra en su ciudad, pero ningún filtro dice su barrio (CA-08)', async () => {
    const slug = await shopWith('HIDDEN', 'Carretilla reforzada');
    const { json } = await search('carretilla');
    expect(json.items.map((item) => item.slug)).toEqual([slug]);
    for (const hidden of ['reservada', '-75.28', 'altico', 'Altico']) {
      expect(JSON.stringify(json)).not.toContain(hidden);
    }
    const { rows } = await owner.query(`select slug from neighborhoods where city_id = ${neiva}`);
    const found = await Promise.all(
      rows.map(({ slug: site }) => find('carretilla', { neighborhood: site })),
    );
    expect(found.length).toBeGreaterThan(200);
    expect(found.flat()).toEqual([]);
  });

  it('una sede aproximada sí se encuentra por su barrio, sin la dirección (CA-08)', async () => {
    const slug = await shopWith('APPROXIMATE', 'Pulidora angular');
    const { json } = await search('pulidora', { neighborhood: 'altico' });
    expect(json.items.map((item) => item.slug)).toEqual([slug]);
    expect(JSON.stringify(json)).not.toContain('reservada');
    expect(await find('pulidora', { neighborhood: 'canaima' })).toEqual([]);
  });

  it('con dos sedes aparece una vez y no dice en cuál hay (CA-09)', async () => {
    const slug = await shopWith('PUBLIC', 'Compresor portátil', ['altico', 'canaima']);
    const results = await Promise.all(
      ['', 'altico', 'canaima'].map((site) =>
        search('compresor', {
          availability: 'IN_STOCK',
          ...(site && { neighborhood: site }),
        }),
      ),
    );
    for (const { json } of results) {
      expect(json).toEqual(results[0]!.json);
      expect(json.items.map((item) => item.slug)).toEqual([slug]);
      expect(JSON.stringify(json)).not.toContain('Sede');
    }
  });
});

describe('visibilidad (CA-01, RT-02)', () => {
  let slug: string;
  let id: string;
  beforeEach(async () => {
    slug = `escalera-${randomBytes(4).toString('hex')}`;
    id = await add({ slug, title: 'Escalera de tijera', category: 'pintura' });
    await work();
    expect(await find('escalera tijera')).toContain(slug);
  });

  it('lo retirado no aparece aunque el índice esté atrasado', async () => {
    for (const status of [
      'PAUSED',
      'SUSPENDED',
      'ARCHIVED',
      'PENDING_REVIEW',
      'REJECTED',
      'DRAFT',
    ]) {
      await owner.query('update listings set status = $2 where id = $1', [id, status]);
      const { rowCount } = await owner.query(
        'select 1 from listing_search_documents where listing_id = $1',
        [id],
      );
      expect(rowCount).toBe(1);
      expect(await find('escalera tijera'), status).not.toContain(slug);
    }
  });

  it('un negocio, una organización o una categoría inactivos lo retiran de inmediato', async () => {
    for (const [table, target, off, on] of [
      ['businesses', shop, "status = 'SUSPENDED'", "status = 'ACTIVE'"],
      ['organizations', org, "status = 'SUSPENDED'", "status = 'ACTIVE'"],
      ['categories', await idOf('categories', 'pintura'), 'is_active = false', 'is_active = true'],
    ]) {
      await owner.query(`update ${table} set ${off} where id = $1`, [target]);
      try {
        expect(await find('escalera tijera'), table).not.toContain(slug);
      } finally {
        await owner.query(`update ${table} set ${on} where id = $1`, [target]);
      }
    }
  });

  it('un precio nuevo filtra bien antes de reindexar', async () => {
    await owner.query(
      "update product_offers set price_type = 'FIXED', price_amount = 777 where listing_id = $1",
      [id],
    );
    expect(await find('escalera', { maxPrice: '800' })).toEqual([slug]);
  });
});

describe('indexar', () => {
  const pending = async (listing: string) =>
    (
      await owner.query(
        "select id from jobs where subject_id = $1 and type = 'search.reindex-listing' and status = 'QUEUED'",
        [listing],
      )
    ).rowCount;

  it('publicar y editar crean una tarea en la misma transacción; un borrador, ninguna', async () => {
    const id = await add({
      slug: 'lija-1',
      title: 'Lija de agua',
      category: 'pintura',
      status: 'DRAFT',
    });
    expect(await pending(id)).toBe(0);
    await owner.query("update listings set status = 'PUBLISHED' where id = $1", [id]);
    expect(await pending(id)).toBe(1);
    expect(await find('lija')).toEqual([]);
    await work();
    expect(await find('lija')).toEqual(['lija-1']);

    await owner.query("update listings set title = 'Papel abrasivo' where id = $1", [id]);
    await work();
    expect(await find('lija')).toEqual([]);
    expect(await find('abrasivo')).toEqual(['lija-1']);

    const client = await owner.connect();
    await client.query('begin');
    await client.query("update listings set title = 'Otro nombre' where id = $1", [id]);
    await client.query("update listings set brand = 'Marca' where id = $1", [id]);
    await client.query('rollback');
    client.release();
    expect(await pending(id)).toBe(0);
  });

  it('repetir una tarea deja el mismo resultado', async () => {
    const id = await add({ slug: 'brocha-1', title: 'Brocha de cerda', category: 'pintura' });
    const read = () =>
      one(
        'select normalized_text, search_vector::text, quality_score from listing_search_documents where listing_id = $1',
        [id],
      );
    await work();
    const before = await read();
    await owner.query('select app.build_search_document($1)', [id]);
    expect(await read()).toEqual(before);
  });

  it('el worker solo prepara la de su tarea y no lee ni escribe el índice', async () => {
    const [mine, foreign] = [
      await add({ slug: 'rodillo-1', title: 'Rodillo felpa', category: 'pintura' }),
      await add({ slug: 'rodillo-2', title: 'Rodillo espuma', category: 'pintura' }),
    ];
    await owner.query("delete from jobs where status = 'QUEUED'");
    const { rows } = await owner.query(
      `insert into jobs (type, organization_id, status, subject_type, subject_id)
       values ('test.run', $1, 'RUNNING', 'LISTING', $2) returning id`,
      [org, mine],
    );
    await db.asJob(rows[0].id, (tx) => tx.execute(sql`select app.index_listing()`));
    const indexed = async (id: string) =>
      (await owner.query('select 1 from listing_search_documents where listing_id = $1', [id]))
        .rowCount;
    expect([await indexed(mine), await indexed(foreign)]).toEqual([1, 0]);
    // Sin una tarea en ejecución no hace nada.
    const queued = await createJob(org, 'QUEUED', foreign);
    await db.asJob(queued, (tx) => tx.execute(sql`select app.index_listing()`));
    expect(await indexed(foreign)).toBe(0);
    await owner.query('delete from jobs where id = $1', [queued]);

    for (const statement of [
      sql`select 1 from listing_search_documents`,
      sql`delete from listing_search_documents`,
      sql`select 1 from listings`,
      sql`select app.build_search_document(${foreign})`,
    ]) {
      await expect(db.asJob(rows[0].id, (tx) => tx.execute(statement))).rejects.toMatchObject({
        cause: { code: '42501' },
      });
    }
  });

  it('el público solo usa la vista y la función previstas', async () => {
    for (const statement of [
      sql`select 1 from listing_search_documents`,
      sql`select 1 from search_synonyms`,
      sql`select app.build_search_document(${shop})`,
    ]) {
      await expect(db.asPublic((tx) => tx.execute(statement))).rejects.toMatchObject({
        cause: { code: '42501' },
      });
    }
  });
});

describe('sinónimos', () => {
  it('se aplican desde la siguiente búsqueda y dejan de aplicarse al quitarlos', async () => {
    expect(await find('caneca')).toEqual([]);
    const pair = { term: 'caneca', expansion: 'vinilo', twoWay: false };
    expect((await admin('POST', '', pair)).status).toBe(204);
    expect(await find('caneca')).toEqual(['vinilo-blanco']);

    expect((await admin('POST', '', { ...pair, term: 'Caneca' })).status).toBe(409);
    const { json } = await admin('GET');
    const saved = json!.items.find(({ term }) => term === 'caneca')!;
    expect(saved).toMatchObject(pair);
    expect((await admin('DELETE', `/${saved.id}`)).status).toBe(204);
    expect((await admin('DELETE', `/${saved.id}`)).status).toBe(404);
    expect(await find('caneca')).toEqual([]);
    const { rows } = await owner.query(
      'select action from audit_logs where target_id = $1 order by id',
      [saved.id],
    );
    expect(rows.map(({ action }) => action)).toEqual(['synonym.added', 'synonym.removed']);
  });

  it('en un solo sentido no aplica al revés; de varias palabras exige todas', async () => {
    await admin('POST', '', {
      term: 'grifo de cocina',
      expansion: 'llave lavaplatos',
      twoWay: false,
    });
    expect(await find('grifo de cocina')).toEqual(['llave-lavaplatos']);
    expect(await find('grifo cocina')).toEqual(['llave-lavaplatos']);
    expect(await find('grifo')).toEqual([]);
    await add({ slug: 'grifo-1', title: 'Grifo para cocina', category: 'pintura' });
    await work();
    expect(await find('llave lavaplatos')).toEqual(['llave-lavaplatos']);
  });

  it('solo los administra la plataforma', async () => {
    const pair = { term: 'uno', expansion: 'dos', twoWay: true };
    for (const [method, path, body] of [
      ['GET', '', undefined],
      ['POST', '', pair],
      ['DELETE', `/${shop}`, undefined],
    ] as const) {
      expect((await admin(method, path, body, cookies.other)).status).toBe(403);
      expect((await admin(method, path, body, '')).status).toBe(401);
    }
  });

  it.each([
    { term: 'a', expansion: 'aspa' },
    { term: 'para', expansion: 'aspa' },
    { term: 'aspa', expansion: 'ASPA' },
    { term: 'una frase con demasiadas palabras largas', expansion: 'aspa' },
  ])('rechaza %o', async (pair) => {
    expect((await admin('POST', '', { ...pair, twoWay: true })).status).toBe(400);
  });
});
