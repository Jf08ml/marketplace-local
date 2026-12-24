import { randomBytes } from 'node:crypto';
import {
  searchTermListSchema,
  type EventOf,
  type SearchTermList,
  type ViewSource,
} from '@marketplace/contracts';
import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { DatabaseService } from '../src/database/database.service.js';
import { AnalyticsCleanup } from '../src/modules/analytics/analytics-cleanup.module.js';
import { hashToken, randomToken } from '../src/modules/auth/index.js';
import { addMember, createOrganization, createUser, owner } from './isolation/fixtures.js';

const PROXY_SECRET = 'secreto-compartido-de-prueba-0123456789';
const PHONE = 'Mozilla/5.0 (Linux; Android 14) Chrome/140.0 Mobile Safari/537.36';
let app: NestExpressApplication;
let base: string;
let org: string;
let business: { id: string; slug: string };
let branch: string;
let listing: { id: string; slug: string };
/** Cada prueba usa otra dirección: así no comparten el límite. */
let ip: string;

const unique = () => randomBytes(6).toString('hex');
/** Solo letras: varias cifras seguidas se tomarían por un teléfono. */
const word = () => unique().replace(/\d/g, (digit) => 'ghijklmnpq'[Number(digit)]!);
async function one(query: string, values: unknown[] = []) {
  return (await owner.query(query, values)).rows[0];
}
async function send(event: unknown, headers: Record<string, string> = {}): Promise<number> {
  const response = await fetch(`${base}/api/v1/public/events`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      origin: 'http://localhost:3000',
      'user-agent': PHONE,
      'x-proxy-secret': PROXY_SECRET,
      'x-client-ip': ip,
      ...headers,
    },
    body: JSON.stringify(event),
  });
  return response.status;
}
const contact = (more: Partial<EventOf<'CONTACT'>> = {}) => ({
  type: 'CONTACT',
  channel: 'WHATSAPP',
  business: business.slug,
  ...more,
});
const saved = async () =>
  (
    await owner.query('select * from contact_events where business_id = $1 order by id', [
      business.id,
    ])
  ).rows;
async function sessionOf(user: string, twoFactor = false): Promise<string> {
  const token = randomToken();
  await owner.query(
    `insert into sessions (user_id, token_hash, expires_at, two_factor_verified_at)
     values ($1, $2, now() + interval '1 day', case when $3 then now() end)`,
    [user, hashToken(token), twoFactor],
  );
  return `session=${token}`;
}

beforeAll(async () => {
  Logger.overrideLogger(false);
  process.env.PROXY_SHARED_SECRET = PROXY_SECRET;
  const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = module.createNestApplication<NestExpressApplication>({ logger: false });
  configureApp(app);
  await app.listen(0, '127.0.0.1');
  base = await app.getUrl();
});
beforeEach(async () => {
  ip = `10.${[...randomBytes(3)].join('.')}`;
  org = await createOrganization();
  const slug = `negocio-${unique()}`;
  business = await one(
    `insert into businesses (organization_id, name, slug, status, whatsapp_phone)
     values ($1, 'Negocio', $2, 'ACTIVE', '+573001112233') returning id, slug`,
    [org, slug],
  );
  branch = (
    await one(
      `insert into branches (organization_id, business_id, name) values ($1, $2, 'Sede sur')
       returning id`,
      [org, business.id],
    )
  ).id;
  listing = await one(
    `insert into listings (organization_id, business_id, listing_type, category_id, title, slug, status)
     values ($1, $2, 'PRODUCT', (select id from categories where slug = 'pintura'),
       'Aspa de prueba', $3, 'PUBLISHED') returning id, slug`,
    [org, business.id, `publicacion-${unique()}`],
  );
});
afterAll(async () => {
  delete process.env.PROXY_SHARED_SECRET;
  await app?.close();
  await owner.end();
});

describe('clics de contacto (CA-02)', () => {
  it('guarda negocio, publicación y sede, sin datos del visitante', async () => {
    expect(await send(contact({ listing: listing.slug, branch: 'Sede sur' }))).toBe(204);
    expect(await send(contact({ channel: 'PHONE' }))).toBe(204);
    const rows = await saved();
    expect(rows).toMatchObject([
      { organization_id: org, listing_id: listing.id, branch_id: branch, channel: 'WHATSAPP' },
      { organization_id: org, listing_id: null, branch_id: null, channel: 'PHONE' },
    ]);
    // Se guardan todos; el mismo visitante se reconoce ese día.
    expect(rows[0].visitor_hash).toBe(rows[1].visitor_hash);
    expect(Object.keys(rows[0]).sort()).toEqual([
      'branch_id',
      'business_id',
      'channel',
      'created_at',
      'id',
      'listing_id',
      'organization_id',
      'visitor_hash',
    ]);
    expect(JSON.stringify(rows)).not.toContain(ip);
  });

  it('una publicación retirada, o de otro negocio, no se asocia', async () => {
    const other = listing.slug;
    await owner.query("update listings set status = 'PAUSED' where id = $1", [listing.id]);
    expect(await send(contact({ listing: other, branch: 'Inventada' }))).toBe(204);
    expect(await saved()).toMatchObject([{ listing_id: null, branch_id: null }]);
  });

  it('responde igual, sin guardar, si el negocio no es público', async () => {
    await owner.query("update businesses set status = 'SUSPENDED' where id = $1", [business.id]);
    expect(await send(contact())).toBe(204);
    expect(await send(contact({ business: 'inventado' }))).toBe(204);
    expect(await saved()).toEqual([]);
  });

  it('no cuenta robots ni miembros del negocio, y sí a otra persona con sesión', async () => {
    const [member, visitor] = [await createUser(), await createUser()];
    await addMember(org, member, 'EMPLOYEE');
    expect(await send(contact(), { 'user-agent': 'Googlebot/2.1' })).toBe(204);
    expect(await send(contact(), { cookie: await sessionOf(member) })).toBe(204);
    expect(await saved()).toEqual([]);
    expect(await send(contact(), { cookie: await sessionOf(visitor) })).toBe(204);
    expect(await send(contact(), { cookie: 'session=invalida' })).toBe(204);
    const rows = await saved();
    expect(rows).toHaveLength(2);
    expect(JSON.stringify(rows)).not.toContain(visitor);
  });

  it('rechaza datos inválidos, campos de más y otro origen', async () => {
    expect(await send(contact({ channel: 'EMAIL' as never }))).toBe(400);
    expect(await send({ ...contact(), phone: '+573000000000' })).toBe(400);
    expect(await send({ type: 'CONTACT' })).toBe(400);
    expect(await send(contact(), { origin: 'https://ajeno.test' })).toBe(403);
    expect(await saved()).toEqual([]);
  });

  it('limita los clics repetidos del mismo visitante', async () => {
    const codes = await Promise.all(Array.from({ length: 65 }, () => send(contact())));
    expect(codes.filter((code) => code === 204)).toHaveLength(60);
    expect(codes.filter((code) => code === 429)).toHaveLength(5);
    expect(await saved()).toHaveLength(60);
  });

  it('ningún rol de la aplicación lee, cambia ni borra las tablas', async () => {
    const { rows } = await owner.query(
      `select r, t from unnest(array['app_public', 'app_user', 'app_platform', 'app_worker', 'app_auth']) r
       cross join unnest(array['contact_events', 'listing_views', 'business_profile_views',
         'search_events', 'search_term_reviews']) t
       where has_any_column_privilege(r, t, 'select, insert, update')
         or has_table_privilege(r, t, 'delete, truncate')`,
    );
    expect(rows).toEqual([]);
    await expect(
      app.get(DatabaseService).asPublic((tx) => tx.execute(sql`select 1 from contact_events`)),
    ).rejects.toThrow();
  });
});

const view = (more: { listing?: string; source?: ViewSource } = {}) => ({
  type: 'VIEW',
  business: business.slug,
  source: 'SEARCH',
  ...more,
});
const views = async (table: 'listing_views' | 'business_profile_views') =>
  (await owner.query(`select * from ${table} where business_id = $1`, [business.id])).rows;

describe('vistas', () => {
  it('cuenta una por visitante al día, con el primer origen', async () => {
    for (const source of ['SEARCH', 'EXTERNAL'] as const) {
      expect(await send(view({ listing: listing.slug, source }))).toBe(204);
      expect(await send(view({ source }))).toBe(204);
    }
    expect(await views('listing_views')).toMatchObject([
      { organization_id: org, listing_id: listing.id, source: 'SEARCH' },
    ]);
    expect(await views('business_profile_views')).toHaveLength(1);
    expect(await send(view({ listing: listing.slug }), { 'x-client-ip': '203.0.113.9' })).toBe(204);
    const rows = await views('listing_views');
    expect(rows).toHaveLength(2);
    expect(Object.keys(rows[0]).sort()).toEqual([
      'business_id',
      'created_at',
      'id',
      'listing_id',
      'organization_id',
      'source',
      'visitor_hash',
    ]);
  });

  it('no cuenta a los miembros, lo retirado ni lo de otro negocio', async () => {
    const member = await createUser();
    await addMember(org, member, 'OWNER');
    const cookie = await sessionOf(member);
    expect(await send(view({ listing: listing.slug }), { cookie })).toBe(204);
    expect(await send(view(), { cookie })).toBe(204);
    await owner.query("update listings set status = 'PAUSED' where id = $1", [listing.id]);
    expect(await send(view({ listing: listing.slug }))).toBe(204);
    await owner.query("update businesses set status = 'SUSPENDED' where id = $1", [business.id]);
    expect(await send(view())).toBe(204);
    expect(await views('listing_views')).toEqual([]);
    expect(await views('business_profile_views')).toEqual([]);
  });

  it('navegar mucho no impide registrar un contacto', async () => {
    const codes = await Promise.all(Array.from({ length: 245 }, () => send(view())));
    expect(codes.filter((code) => code === 429)).toHaveLength(5);
    expect(await send(contact())).toBe(204);
  });
});

describe('búsquedas', () => {
  let platform: string;
  const search = (q: string, results = 0, filters: Record<string, string> = {}) =>
    send({ type: 'SEARCH', search: { q, city: 'neiva', ...filters }, results });
  const found = async (q: string) =>
    (await owner.query('select * from search_events where query_text = $1', [q])).rows;
  async function terms<T = SearchTermList>(
    method = 'GET',
    path = '',
    body?: object,
    cookie = platform,
  ) {
    const response = await fetch(`${base}/api/v1/admin/search-terms${path}`, {
      method,
      headers: { 'content-type': 'application/json', origin: 'http://localhost:3000', cookie },
      ...(body && { body: JSON.stringify(body) }),
    });
    const text = await response.text();
    return { status: response.status, json: (text ? JSON.parse(text) : null) as T };
  }
  const listed = async (term: string, reviewed = false) =>
    (await terms('GET', `?reviewed=${reviewed}`)).json.items.find((item) => item.term === term);

  beforeAll(async () => {
    const user = await createUser();
    await owner.query('insert into platform_admins (user_id) values ($1)', [user]);
    platform = await sessionOf(user, true);
  });

  it('registra que buscó cerca, y rechaza cualquier dato de dónde', async () => {
    const q = `Cerca ${word()}`;
    const point = { latitude: '2.927', longitude: '-75.289' };
    for (const extra of [point, { near: '2.927,-75.289' }, { nearby: '2.927' }]) {
      expect(await search(q, 1, extra as Record<string, string>)).toBe(400);
    }
    expect(await found(q)).toEqual([]);
    expect(await search(q, 0, { nearby: 'true' })).toBe(204);
    expect((await found(q))[0].filters).toEqual({ nearby: 'true' });
    // Cerca de un punto, no hallar nada no dice que falte oferta en la ciudad.
    expect(await listed(q.toLowerCase())).toBeUndefined();
  });

  it('guarda el texto, los filtros y cuántos resultados hubo', async () => {
    const q = `Aspa ${word()}`;
    expect(await search(q, 3, { type: 'PRODUCT', maxPrice: '20000', neighborhood: 'altico' })).toBe(
      204,
    );
    const [row] = await found(q);
    expect(row).toMatchObject({
      normalized_query: q.toLowerCase(),
      filters: { type: 'PRODUCT', maxPrice: 20_000 },
      results_count: 3,
    });
    expect(row.neighborhood_id).not.toBeNull();
    expect(Object.keys(row).sort()).toEqual([
      'city_id',
      'created_at',
      'filters',
      'id',
      'neighborhood_id',
      'normalized_query',
      'query_text',
      'results_count',
      'visitor_hash',
    ]);
  });

  it('quita correos y teléfonos antes de guardar, y no los lleva a la lista', async () => {
    const text = `plomero ${word()}`;
    expect(await search(`${text} 300 123 4567 ana@example.test`)).toBe(204);
    const [row] = await found(text);
    expect(row).toMatchObject({ normalized_query: null });
    expect(await listed(text)).toBeUndefined();
  });

  it('no guarda una categoría inventada, otra ciudad ni «Ver más»', async () => {
    const q = `aspa ${word()}`;
    expect(await search(q, 1, { category: 'texto-inventado' })).toBe(204);
    expect(await search(q, 1, { city: 'inventada' })).toBe(204);
    expect(await search(q, 1, { cursor: `1.000000_${business.id}` })).toBe(400);
    expect(await found(q)).toMatchObject([{ filters: {} }]);
  });

  it('junta las búsquedas sin resultados y permite clasificarlas (RF-ANA-02)', async () => {
    const name = word();
    const term = `taladro ${name}`;
    // La misma persona dos veces cuenta una; con filtros o con resultados, ninguna.
    await search(`Taladro ${name}`);
    await search(`TALADRO, ${name}`);
    expect(await listed(term)).toMatchObject({ searches: 1, classification: null });
    ip = '203.0.113.20';
    await search(`taladros ${name}`, 0, { type: 'PRODUCT' });
    await search(`taládro ${name}`);
    ip = '203.0.113.21';
    await search(`taladro ${name}`, 2);

    const { json } = await terms();
    expect(searchTermListSchema.safeParse(json).error).toBeUndefined();
    expect(json.pendingRepeated).toBeGreaterThan(0);
    expect(await listed(term)).toMatchObject({ searches: 2, example: `taládro ${name}` });
    expect(JSON.stringify(json)).not.toMatch(/[0-9a-f]{32}/);

    const review = { term, classification: 'NO_SUPPLY', notes: 'Preguntar en ferreterías' };
    expect((await terms('POST', '/review', review)).status).toBe(204);
    expect(await listed(term)).toBeUndefined();
    expect(await listed(term, true)).toMatchObject(review);
    const changed = { ...review, classification: 'TYPO', notes: null };
    expect((await terms('POST', '/review', changed)).status).toBe(204);
    expect(await listed(term, true)).toMatchObject(changed);
    expect((await terms()).json.pendingRepeated).toBe(json.pendingRepeated - 1);
  });

  it('solo la plataforma con segundo factor ve y clasifica', async () => {
    const outsider = await sessionOf(await createUser(), true);
    const body = { term: 'x', classification: 'SPAM', notes: null };
    for (const [cookie, status] of [
      ['', 401],
      [outsider, 403],
    ] as const) {
      expect((await terms('GET', '', undefined, cookie)).status).toBe(status);
      expect((await terms('POST', '/review', body, cookie)).status).toBe(status);
    }
    expect((await terms('POST', '/review', { ...body, term: unique() })).status).toBe(404);
    expect((await terms('POST', '/review', { ...body, classification: 'OTRA' })).status).toBe(400);
  });
});

describe('retención', () => {
  it('borra el detalle con más de 90 días y conserva la clasificación', async () => {
    const q = `viejo ${word()}`;
    const record = async () => {
      await send(contact());
      await send(view());
      await send(view({ listing: listing.slug }));
      await send({ type: 'SEARCH', search: { q, city: 'neiva' }, results: 0 });
    };
    await record();
    await owner.query("insert into search_term_reviews select $1, 'SPAM', null, $2", [
      q,
      await createUser(),
    ]);
    const age = async (days: number) => {
      for (const table of ['contact_events', 'listing_views', 'business_profile_views']) {
        await owner.query(
          `update ${table} set created_at = now() - make_interval(days => $2) where business_id = $1`,
          [business.id, days],
        );
      }
      await owner.query(
        'update search_events set created_at = now() - make_interval(days => $2) where query_text = $1',
        [q, days],
      );
    };
    const left = async () =>
      (
        await one(
          `select (select count(*) from contact_events where business_id = $1)
            + (select count(*) from listing_views where business_id = $1)
            + (select count(*) from business_profile_views where business_id = $1)
            + (select count(*) from search_events where query_text = $2) as n`,
          [business.id, q],
        )
      ).n;
    const cleanup = app.get(AnalyticsCleanup, { strict: false });
    await age(89);
    await cleanup.run();
    expect(await left()).toBe('4');
    await age(91);
    await cleanup.run();
    expect(await left()).toBe('0');
    expect(
      await one('select 1 as ok from search_term_reviews where normalized_query = $1', [q]),
    ).toEqual({ ok: 1 });
  });
});
