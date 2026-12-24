import { randomBytes } from 'node:crypto';
import type { PublicEvent } from '@marketplace/contracts';
import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { DatabaseService } from '../src/database/database.service.js';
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
const contact = (more: Partial<PublicEvent> = {}) => ({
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
async function sessionOf(user: string): Promise<string> {
  const token = randomToken();
  await owner.query(
    `insert into sessions (user_id, token_hash, expires_at)
     values ($1, $2, now() + interval '1 day')`,
    [user, hashToken(token)],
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

  it('ningún rol de la aplicación lee, cambia ni borra la tabla', async () => {
    const { rows } = await owner.query(
      `select r from unnest(array['app_public', 'app_user', 'app_platform', 'app_worker', 'app_auth']) r
       where has_any_column_privilege(r, 'contact_events', 'select, insert, update')
         or has_table_privilege(r, 'contact_events', 'delete, truncate')`,
    );
    expect(rows).toEqual([]);
    await expect(
      app.get(DatabaseService).asPublic((tx) => tx.execute(sql`select 1 from contact_events`)),
    ).rejects.toThrow();
  });
});
