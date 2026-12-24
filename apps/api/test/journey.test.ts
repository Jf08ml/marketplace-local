import { randomInt, randomUUID } from 'node:crypto';
import type {
  AdminOrganization,
  Business,
  Listing,
  Organization,
  PublicListing,
  ReceivedInvitation,
  SearchResults,
  VerificationSummary,
} from '@marketplace/contracts';
import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { JobRunner } from '../src/modules/jobs/index.js';
import { Mailer, type MailMessage } from '../src/modules/mail/index.js';
import { owner } from './isolation/fixtures.js';

/**
 * Recorrido del Sprint 3 solo con la API: registro → verificación → publicación → búsqueda. La base
 * se usa para tres cosas: nombrar al administrador, dar por comprobado su segundo factor y leer
 * identificadores del catálogo.
 */
const PASSWORD = 'clave-segura-de-prueba';
const inbox: MailMessage[] = [];
let app: NestExpressApplication;
let base: string;
let ids: Record<'city' | 'neighborhood' | 'category', string>;
let reviewer: string;

async function api<T = unknown>(cookie: string, method: string, path: string, body?: unknown) {
  const response = await fetch(`${base}/api/${path}`, {
    method,
    headers: { 'content-type': 'application/json', origin: 'http://localhost:3000', cookie },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  return {
    status: response.status,
    json: (text ? JSON.parse(text) : null) as T,
    cookie: response.headers.get('set-cookie')?.split(';')[0] ?? '',
  };
}
async function ok<T>(...call: Parameters<typeof api>): Promise<T> {
  const { status, json } = await api<T>(...call);
  expect(status, `${call[1]} ${call[2]}: ${JSON.stringify(json)}`).toBeLessThan(300);
  return json;
}
async function register(): Promise<{ email: string; cookie: string }> {
  const email = `recorrido-${randomUUID()}@example.test`;
  const consent = { acceptTerms: true, acceptPrivacy: true };
  await ok('', 'POST', 'auth/register', {
    fullName: 'Persona Prueba',
    email,
    password: PASSWORD,
    ...consent,
  });
  const mail = inbox.findLast(({ to }) => to === email)!;
  await ok('', 'POST', 'auth/verify-email', { token: /#token=([\w-]{43})/.exec(mail.text)![1] });
  const { status, cookie } = await api('', 'POST', 'auth/login', { email, password: PASSWORD });
  expect(status).toBe(200);
  return { email, cookie };
}
/** El worker procesa lo pendiente. */
async function work() {
  while (await app.get(JobRunner).runNext());
}
async function find(q: string): Promise<string[]> {
  await work();
  const query = new URLSearchParams({ q, city: 'neiva' });
  const { items } = await ok<SearchResults>('', 'GET', `v1/public/search?${query}`);
  return items.map(({ slug }) => slug);
}

const legalInfo = () => ({
  legalName: 'Persona de prueba',
  documentType: 'CC',
  documentNumber: String(randomInt(10_000_000, 999_999_999)),
  notificationAddress: 'Dirección de prueba',
  notificationCityId: ids.city,
  phone: '+573000000000',
});
const business = () => ({
  name: 'Ferretería de prueba',
  description: null,
  whatsappPhone: '+573000000000',
  publicPhone: null,
  primaryCategoryId: ids.category,
  otherCategoryIds: [],
});
const branch = () => ({
  name: 'Sede única',
  phone: null,
  whatsappPhone: null,
  openingHours: null,
  isPrimary: true,
  status: 'ACTIVE',
  location: {
    cityId: ids.city,
    neighborhoodId: ids.neighborhood,
    address: 'Calle de prueba 123',
    addressNotes: null,
    position: { latitude: 2.92735, longitude: -75.28942 },
    visibility: 'PUBLIC',
  },
});
const listing = (businessId: string, title: string) => ({
  type: 'PRODUCT',
  businessId,
  title,
  description: null,
  externalRef: null,
  brand: null,
  modelReference: null,
  categoryId: ids.category,
  offer: { priceType: 'FIXED', priceAmount: 45_000, unit: 'UNIT', availability: 'IN_STOCK' },
});
async function approve(businessId: string) {
  const { items } = await ok<{ items: VerificationSummary[] }>(
    reviewer,
    'GET',
    'v1/admin/verifications',
  );
  const { id } = items.find((item) => item.business.id === businessId)!;
  await ok(reviewer, 'POST', `v1/admin/verifications/${id}/take`, {});
  await ok(reviewer, 'POST', `v1/admin/verifications/${id}/decision`, {
    decision: 'APPROVE',
    method: 'CALL',
    checks: ['IDENTITY', 'CONTACT'],
  });
}

beforeAll(async () => {
  Logger.overrideLogger(false);
  const module = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(Mailer)
    .useValue({ send: async (message: MailMessage) => void inbox.push(message) })
    .compile();
  app = module.createNestApplication<NestExpressApplication>({ logger: false });
  configureApp(app);
  await app.listen(0, '127.0.0.1');
  base = await app.getUrl();
  const { rows } = await owner.query(`
    select c.id as city, (select id from categories where slug = 'pintura') as category,
      (select id from neighborhoods where city_id = c.id and slug = 'altico') as neighborhood
    from cities c where c.slug = 'neiva'`);
  ids = rows[0];
  const admin = await register();
  await owner.query(
    `with admin as (insert into platform_admins (user_id) select id from users where email = $1 returning user_id)
     update sessions set two_factor_verified_at = now() from admin where sessions.user_id = admin.user_id`,
    [admin.email],
  );
  reviewer = admin.cookie;
}, 30_000);
afterAll(async () => {
  await app?.close();
  await owner.end();
});

describe('recorrido del comercio', () => {
  it('de la cuenta nueva a aparecer en la búsqueda, y salir al pausar', async () => {
    const { cookie } = await register();
    const org = await ok<Organization>(cookie, 'POST', 'v1/orgs', {
      name: 'Organización',
      type: 'COMPANY',
      legalInfo: legalInfo(),
    });
    const path = `v1/orgs/${org.id}`;
    const saved = await ok<Business>(cookie, 'POST', `${path}/businesses`, business());
    await ok(cookie, 'POST', `${path}/businesses/${saved.id}/branches`, branch());
    const { id } = await ok<Listing>(
      cookie,
      'POST',
      `${path}/listings`,
      listing(saved.id, 'Hidrolavadora compacta'),
    );
    expect(await find('hidrolavadora'), 'borrador').toEqual([]);

    // Publicar antes de la verificación deja la publicación en espera.
    await ok(cookie, 'POST', `${path}/listings/${id}/publish`, {});
    expect(await find('hidrolavadora'), 'negocio sin verificar').toEqual([]);
    await ok(cookie, 'POST', `${path}/businesses/${saved.id}/verification`, {});
    expect(await find('hidrolavadora'), 'en verificación').toEqual([]);

    await approve(saved.id);
    const [slug, ...others] = await find('idrolabadora');
    expect(others).toEqual([]);
    const shown = await ok<PublicListing>('', 'GET', `v1/public/listings/${slug}`);
    expect(shown).toMatchObject({
      title: 'Hidrolavadora compacta',
      offer: { priceAmount: 45_000 },
      business: { name: 'Ferretería de prueba', verified: true },
    });

    expect(JSON.stringify(shown)).not.toContain('75.28');

    await ok(cookie, 'POST', `${path}/listings/${id}/pause`, {});
    expect(await find('hidrolavadora'), 'pausada').toEqual([]);
    expect((await api('', 'GET', `v1/public/listings/${slug}`)).status).toBe(404);
  });

  it('uno asistido no aparece hasta que su propietario acepta y se verifica (CA-07)', async () => {
    const org = await ok<AdminOrganization>(reviewer, 'POST', 'v1/admin/organizations', {
      name: 'Asistida',
      type: 'COMPANY',
    });
    const path = `v1/orgs/${org.id}`;
    const saved = await ok<Business>(reviewer, 'POST', `${path}/businesses`, business());
    await ok(reviewer, 'POST', `${path}/businesses/${saved.id}/branches`, branch());
    const { id } = await ok<Listing>(
      reviewer,
      'POST',
      `${path}/listings`,
      listing(saved.id, 'Motosierra pequeña'),
    );
    const publish = `${path}/listings/${id}/publish`;
    const verify = `${path}/businesses/${saved.id}/verification`;
    expect((await api(reviewer, 'POST', publish, {})).status).toBe(403);
    expect(await find('motosierra'), 'sin aceptar').toEqual([]);

    const boss = await register();
    await ok(reviewer, 'POST', `v1/admin/organizations/${org.id}/owner-invitation`, {
      email: boss.email,
    });
    const { items } = await ok<{ items: ReceivedInvitation[] }>(
      boss.cookie,
      'GET',
      'v1/invitations',
    );
    await ok(boss.cookie, 'POST', `v1/invitations/${items[0]!.id}/accept`);
    expect((await api(boss.cookie, 'POST', publish, {})).status, 'sin datos legales').toBe(409);
    await ok(boss.cookie, 'PUT', `${path}/legal-info`, legalInfo());
    await ok(boss.cookie, 'POST', publish, {});
    await ok(boss.cookie, 'POST', verify, {});
    expect(await find('motosierra'), 'en verificación').toEqual([]);
    await approve(saved.id);
    expect(await find('motosierra')).toHaveLength(1);
  });
});
