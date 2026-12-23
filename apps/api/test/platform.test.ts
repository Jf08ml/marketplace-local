import { randomBytes, randomInt } from 'node:crypto';
import type {
  AdminOrganization,
  Business,
  LegalInfo,
  Organization,
  ReceivedInvitation,
  Verification,
  VerificationSummary,
} from '@marketplace/contracts';
import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { DatabaseService } from '../src/database/database.service.js';
import { hashToken } from '../src/modules/auth/index.js';
import { Mailer, type MailMessage } from '../src/modules/mail/index.js';
import { addMember, createOrganization, createUser, owner } from './isolation/fixtures.js';

interface Person {
  id: string;
  email: string;
  cookie: string;
}

class Inbox extends Mailer {
  messages: MailMessage[] = [];
  failing = false;
  send(message: MailMessage) {
    if (this.failing) return Promise.reject(new Error('sin conexión'));
    this.messages.push(message);
    return Promise.resolve();
  }
}

const inbox = new Inbox();
let app: NestExpressApplication;
let base: string;
let db: DatabaseService;
let city: string;
let category: string;
/** Administrador con segundo factor comprobado. */
let reviewer: Person;

async function person({ verified = false } = {}): Promise<Person> {
  const id = await createUser();
  const token = randomBytes(32).toString('base64url');
  await owner.query(
    `insert into sessions (user_id, token_hash, expires_at, two_factor_verified_at)
     values ($1, $2, now() + interval '1 hour', case when $3 then now() end)`,
    [id, hashToken(token), verified],
  );
  return { id, email: `${id}@example.test`, cookie: `session=${token}` };
}
async function platformAdmin(verified = true): Promise<Person> {
  const who = await person({ verified });
  await owner.query('insert into platform_admins (user_id) values ($1)', [who.id]);
  return who;
}

async function api<T = { detail?: string }>(
  who: Person | null,
  method: string,
  path: string,
  body?: unknown,
) {
  const response = await fetch(`${base}/api/v1/${path}`, {
    method,
    headers: {
      'content-type': 'application/json',
      origin: 'http://localhost:3000',
      ...(who && { cookie: who.cookie }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  return { status: response.status, json: (text ? JSON.parse(text) : null) as T };
}

const legalInfo = (overrides: object = {}) => ({
  legalName: 'Persona de prueba',
  documentType: 'CC',
  documentNumber: String(randomInt(10_000_000, 999_999_999)),
  notificationAddress: 'Dirección de prueba',
  notificationCityId: city,
  phone: '+573000000000',
  ...overrides,
});
const businessInput = (overrides: object = {}) => ({
  name: 'Negocio de prueba',
  description: null,
  whatsappPhone: '+573000000000',
  publicPhone: null,
  primaryCategoryId: category,
  otherCategoryIds: [],
  ...overrides,
});
const listingInput = (businessId: string, overrides: object = {}) => ({
  type: 'PRODUCT',
  businessId,
  title: 'Producto de prueba',
  description: null,
  externalRef: null,
  brand: null,
  modelReference: null,
  categoryId: category,
  offer: { priceType: 'FIXED', priceAmount: 1000, unit: 'UNIT', availability: 'IN_STOCK' },
  ...overrides,
});

/** Organización aceptada por su propietario, con un negocio que cumple los requisitos. */
async function readyBusiness() {
  const boss = await person();
  const created = await api<Organization>(boss, 'POST', 'orgs', {
    name: 'Organización',
    type: 'COMPANY',
    legalInfo: legalInfo(),
  });
  expect(created.status).toBe(201);
  const org = created.json.id;
  const business = (await api<Business>(boss, 'POST', `orgs/${org}/businesses`, businessInput()))
    .json.id;
  const path = `orgs/${org}/businesses/${business}`;
  expect((await api(boss, 'PUT', `${path}/coverage`, { type: 'CITY', cityId: city })).status).toBe(
    200,
  );
  return { boss, org, business, path };
}
type Ready = Awaited<ReturnType<typeof readyBusiness>>;

async function createListing({ boss, org, business }: Ready, overrides: object = {}) {
  const path = `orgs/${org}/listings`;
  const { json, status } = await api<{ id: string }>(
    boss,
    'POST',
    path,
    listingInput(business, overrides),
  );
  expect(status).toBe(201);
  expect((await api(boss, 'POST', `${path}/${json.id}/publish`, {})).status).toBe(200);
  return json.id;
}
const listingStatus = async (id: string) =>
  (await owner.query('select status, status_reason from listings where id = $1', [id])).rows[0];
const submit = ({ boss, path }: Ready) => api<Business>(boss, 'POST', `${path}/verification`, {});
const queue = async () =>
  (await api<{ items: VerificationSummary[] }>(reviewer, 'GET', 'admin/verifications')).json.items;
const openFor = async (business: string) =>
  (await queue()).find((item) => item.business.id === business);
const decide = (id: string, body: object) =>
  api<{ notified: boolean }>(reviewer, 'POST', `admin/verifications/${id}/decision`, body);
const APPROVE = { decision: 'APPROVE', method: 'CALL', checks: ['IDENTITY', 'CONTACT'] };

/** Envía el negocio y toma la revisión. */
async function taken(ready: Ready): Promise<string> {
  expect((await submit(ready)).status).toBe(200);
  const { id } = (await openFor(ready.business))!;
  expect((await api(reviewer, 'POST', `admin/verifications/${id}/take`, {})).status).toBe(204);
  return id;
}
async function activeBusiness(): Promise<Ready> {
  const ready = await readyBusiness();
  expect((await decide(await taken(ready), APPROVE)).status).toBe(200);
  return ready;
}
const audits = async (org: string, action: string) =>
  (
    await owner.query(
      'select actor_type, changes from audit_logs where organization_id = $1 and action = $2',
      [org, action],
    )
  ).rows;

beforeAll(async () => {
  Logger.overrideLogger(false);
  const module = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(Mailer)
    .useValue(inbox)
    .compile();
  app = module.createNestApplication<NestExpressApplication>({ logger: false });
  configureApp(app);
  await app.listen(0, '127.0.0.1');
  base = await app.getUrl();
  db = app.get(DatabaseService);
  city = (await owner.query('select id from cities where is_active limit 1')).rows[0].id;
  category = (await owner.query("select id from categories where slug = 'pintura'")).rows[0].id;
  reviewer = await platformAdmin();
});
beforeEach(() => {
  inbox.messages = [];
  inbox.failing = false;
});
afterAll(async () => {
  await app?.close();
  await owner.end();
});

describe('acceso a la administración', () => {
  it('exige administrador vigente con segundo factor en todas las rutas', async () => {
    const outsider = await person({ verified: true });
    const withoutCode = await platformAdmin(false);
    const revoked = await platformAdmin();
    await owner.query('update platform_admins set revoked_at = now() where user_id = $1', [
      revoked.id,
    ]);
    const id = reviewer.id;
    const routes: [string, string][] = [
      ['GET', 'admin/verifications'],
      ['GET', `admin/verifications/${id}`],
      ['POST', `admin/verifications/${id}/take`],
      ['POST', `admin/verifications/${id}/decision`],
      ['GET', 'admin/listings'],
      ['GET', `admin/listings/${id}`],
      ['POST', `admin/listings/${id}/decision`],
      ['GET', 'admin/organizations'],
      ['POST', 'admin/organizations'],
      ['GET', `admin/organizations/${id}`],
      ['POST', `admin/organizations/${id}/owner-invitation`],
      ['PUT', `admin/organizations/${id}/listing-limit`],
      ['POST', `admin/organizations/${id}/legal-info`],
    ];
    for (const [method, path] of routes) {
      const body = method === 'GET' ? undefined : {};
      expect((await api(null, method, path, body)).status, path).toBe(401);
      for (const who of [outsider, withoutCode, revoked]) {
        expect((await api(who, method, path, body)).status, path).toBe(403);
      }
    }
  });

  it('la base también rechaza a quien no administra la plataforma', async () => {
    const { org, business, boss } = await readyBusiness();
    const seen = await db.asPlatform(boss.id, (tx) =>
      tx.execute(sql`select id from businesses where id = ${business}`),
    );
    expect(seen.rows).toEqual([]);
    for (const call of [
      sql`select app.read_legal_info(${org}, 'motivo de sobra')`,
      sql`select app.set_listing_limit(${org}, 9000, 'motivo de sobra')`,
      sql`select app.create_assisted_organization('Otra', 'COMPANY')`,
    ]) {
      await expect(db.asPlatform(boss.id, (tx) => tx.execute(call))).rejects.toMatchObject({
        cause: { code: 'MP403' },
      });
    }
  });

  it('la plataforma no escribe directamente ni lee datos legales sin la función', async () => {
    const { org, business } = await readyBusiness();
    for (const statement of [
      sql`update businesses set status = 'ACTIVE' where id = ${business}`,
      sql`update listings set title = 'Cambiado'`,
      sql`update organizations set listing_limit = 9 where id = ${org}`,
      sql`select * from organization_legal_info`,
      sql`select token_hash from membership_invitations`,
    ]) {
      await expect(db.asPlatform(reviewer.id, (tx) => tx.execute(statement))).rejects.toMatchObject(
        { cause: { code: '42501' } },
      );
    }
  });
});

describe('verificación', () => {
  it('no se envía si falta un requisito', async () => {
    const ready = await readyBusiness();
    await api(ready.boss, 'DELETE', `${ready.path}/coverage`);
    const refused = await submit(ready);
    expect(refused.status).toBe(409);
    expect((refused.json as { detail?: string }).detail).toContain('Faltan datos');

    await api(ready.boss, 'PUT', `${ready.path}/coverage`, { type: 'CITY', cityId: city });
    await api(ready.boss, 'PUT', ready.path, businessInput({ whatsappPhone: null }));
    expect((await submit(ready)).status).toBe(409);
  });

  it('un empleado no puede enviarlo y otra organización no lo encuentra', async () => {
    const ready = await readyBusiness();
    const employee = await person();
    await addMember(ready.org, employee.id, 'EMPLOYEE');
    expect((await submit({ ...ready, boss: employee })).status).toBe(403);
    const other = await readyBusiness();
    expect(
      (
        await api(
          other.boss,
          'POST',
          `orgs/${other.org}/businesses/${ready.business}/verification`,
          {},
        )
      ).status,
    ).toBe(404);
  });

  it('al aprobar, activa el negocio y publica lo pendiente sin alertas', async () => {
    const ready = await readyBusiness();
    const clean = await createListing(ready);
    const linked = await createListing(ready, { description: 'Mira www.ejemplo.com' });
    expect((await listingStatus(clean)).status).toBe('PENDING_REVIEW');

    const sent = await submit(ready);
    expect(sent.json).toMatchObject({
      status: 'PENDING_VERIFICATION',
      verifiedAt: null,
      verification: { status: 'SUBMITTED', message: null },
    });
    // Enviarlo dos veces no crea otra.
    expect((await submit(ready)).status).toBe(409);
    const { id } = (await openFor(ready.business))!;
    // Hay que tomarla antes de decidir.
    expect((await decide(id, APPROVE)).status).toBe(409);
    await api(reviewer, 'POST', `admin/verifications/${id}/take`, {});
    const detail = await api<Verification>(reviewer, 'GET', `admin/verifications/${id}`);
    expect(detail.json).toMatchObject({
      status: 'IN_REVIEW',
      business: { id: ready.business, coverage: { type: 'CITY' } },
      organization: { id: ready.org },
    });

    expect((await decide(id, APPROVE)).json).toEqual({ notified: true });
    const business = await api<Business>(ready.boss, 'GET', ready.path);
    expect(business.json).toMatchObject({
      status: 'ACTIVE',
      verifiedAt: expect.any(String),
      verification: { status: 'APPROVED', message: null },
    });
    expect((await listingStatus(clean)).status).toBe('PUBLISHED');
    expect((await listingStatus(linked)).status).toBe('PENDING_REVIEW');
    expect(await openFor(ready.business)).toBeUndefined();
    expect(inbox.messages).toMatchObject([
      { to: ready.boss.email, subject: 'Verificamos tu negocio' },
    ]);
    const [audit] = await audits(ready.org, 'business.verification_decided');
    expect(audit).toMatchObject({
      actor_type: 'PLATFORM',
      changes: { decision: 'APPROVE', method: 'CALL', checks: ['IDENTITY', 'CONTACT'] },
    });
    // Lo que se publica después sale directo.
    expect((await listingStatus(await createListing(ready))).status).toBe('PUBLISHED');
  });

  it('aprobar exige haber comprobado identidad y contacto', async () => {
    const id = await taken(await readyBusiness());
    for (const checks of [[], ['IDENTITY'], ['CONTACT', 'LOCATION'], ['IDENTITY', 'IDENTITY']]) {
      expect((await decide(id, { ...APPROVE, checks })).status).toBe(400);
    }
    expect((await decide(id, { decision: 'APPROVE', checks: APPROVE.checks })).status).toBe(400);
    expect((await decide(id, { decision: 'REJECT' })).status).toBe(400);
  });

  it('pide información, el negocio corrige y reenvía la misma verificación', async () => {
    const ready = await readyBusiness();
    const id = await taken(ready);
    const message = 'El WhatsApp no responde. Revisa el número.';
    await decide(id, { decision: 'REQUEST_INFO', message });
    expect((await api<Business>(ready.boss, 'GET', ready.path)).json).toMatchObject({
      status: 'PENDING_VERIFICATION',
      verification: { status: 'NEEDS_INFO', message },
    });
    expect(inbox.messages[0]!.text).toContain(message);
    expect((await submit(ready)).json.verification?.status).toBe('SUBMITTED');
    expect((await openFor(ready.business))!.id).toBe(id);
  });

  it('rechaza con motivo y un nuevo intento crea otra', async () => {
    const ready = await readyBusiness();
    const id = await taken(ready);
    const message = 'El documento no corresponde al nombre.';
    await decide(id, { decision: 'REJECT', message });
    expect((await api<Business>(ready.boss, 'GET', ready.path)).json).toMatchObject({
      status: 'REJECTED',
      verification: { status: 'REJECTED', message },
    });
    expect((await submit(ready)).json.status).toBe('PENDING_VERIFICATION');
    expect((await openFor(ready.business))!.id).not.toBe(id);
  });

  it('no aprueba un negocio que quedó incompleto después de enviarlo', async () => {
    const ready = await readyBusiness();
    const id = await taken(ready);
    await api(ready.boss, 'DELETE', `${ready.path}/coverage`);
    expect((await decide(id, APPROVE)).status).toBe(409);
  });

  it('si el correo falla, la decisión se guarda y lo dice', async () => {
    const ready = await readyBusiness();
    const id = await taken(ready);
    inbox.failing = true;
    expect((await decide(id, APPROVE)).json).toEqual({ notified: false });
    expect((await api<Business>(ready.boss, 'GET', ready.path)).json.status).toBe('ACTIVE');
  });

  it('dos decisiones a la vez: solo cuenta una', async () => {
    const id = await taken(await readyBusiness());
    const results = await Promise.all([decide(id, APPROVE), decide(id, APPROVE)]);
    expect(results.map(({ status }) => status).sort()).toEqual([200, 409]);
  });
});

describe('cambio de datos legales', () => {
  it('cambiar el documento vuelve a verificar sin retirar el negocio', async () => {
    const ready = await activeBusiness();
    const path = `orgs/${ready.org}/legal-info`;
    const current = (await api<LegalInfo>(ready.boss, 'GET', path)).json;
    const same = legalInfo({ documentNumber: current.documentNumber });
    // Dirección y teléfono no identifican al titular.
    await api(ready.boss, 'PUT', path, { ...same, phone: '+573111111111' });
    expect(await openFor(ready.business)).toBeUndefined();

    expect((await api(ready.boss, 'PUT', path, legalInfo())).status).toBe(200);
    expect((await api<Business>(ready.boss, 'GET', ready.path)).json).toMatchObject({
      status: 'ACTIVE',
      verifiedAt: null,
      verification: { status: 'SUBMITTED' },
    });
    const { id } = (await openFor(ready.business))!;
    await api(reviewer, 'POST', `admin/verifications/${id}/take`, {});
    // Un activo no se rechaza.
    expect(
      (await decide(id, { decision: 'REJECT', message: 'No corresponde al titular.' })).status,
    ).toBe(409);
    // Si cambian durante la revisión, hay que empezarla de nuevo.
    await api(ready.boss, 'PUT', path, legalInfo());
    expect((await decide(id, APPROVE)).status).toBe(409);
    await api(reviewer, 'POST', `admin/verifications/${id}/take`, {});
    expect((await decide(id, APPROVE)).status).toBe(200);
    expect((await api<Business>(ready.boss, 'GET', ready.path)).json.verifiedAt).not.toBeNull();
  });

  it('solo el propietario los cambia y no puede usar un documento registrado', async () => {
    const ready = await readyBusiness();
    const other = await readyBusiness();
    const admin = await person();
    await addMember(ready.org, admin.id, 'ADMIN');
    const path = `orgs/${ready.org}/legal-info`;
    expect((await api(admin, 'PUT', path, legalInfo())).status).toBe(403);
    const taken = (await api<LegalInfo>(other.boss, 'GET', `orgs/${other.org}/legal-info`)).json;
    expect(
      (await api(ready.boss, 'PUT', path, legalInfo({ documentNumber: taken.documentNumber })))
        .status,
    ).toBe(409);
  });

  it('la plataforma los lee solo con motivo, y queda en la auditoría', async () => {
    const { org } = await readyBusiness();
    const path = `admin/organizations/${org}/legal-info`;
    for (const body of [{}, { reason: ' ' }, { reason: 'corto' }]) {
      expect((await api(reviewer, 'POST', path, body)).status).toBe(400);
    }
    expect(await audits(org, 'organization.legal_info_read')).toEqual([]);
    const reason = 'Comprobar identidad del titular';
    const { status, json } = await api<LegalInfo>(reviewer, 'POST', path, { reason });
    expect(status).toBe(200);
    expect(json).toMatchObject({ legalName: 'Persona de prueba', notificationCity: { id: city } });
    expect(await audits(org, 'organization.legal_info_read')).toEqual([
      { actor_type: 'PLATFORM', changes: { reason } },
    ]);
  });
});

describe('revisión de publicaciones', () => {
  it('aprueba o rechaza las retenidas por una alerta', async () => {
    const ready = await activeBusiness();
    const linked = { description: 'Mira www.ejemplo.com' };
    const [good, bad] = [await createListing(ready, linked), await createListing(ready, linked)];
    const list = await api<{ items: { id: string }[] }>(reviewer, 'GET', 'admin/listings');
    expect(list.json.items.map(({ id }) => id)).toEqual(expect.arrayContaining([good, bad]));
    expect((await api(reviewer, 'GET', `admin/listings/${good}`)).json).toMatchObject({
      listing: { id: good, description: linked.description, offer: { priceAmount: 1000 } },
      business: { id: ready.business },
    });

    const review = (id: string, body: object) =>
      api(reviewer, 'POST', `admin/listings/${id}/decision`, body);
    expect((await review(good, { decision: 'APPROVE' })).status).toBe(204);
    expect((await listingStatus(good)).status).toBe('PUBLISHED');
    expect((await review(good, { decision: 'APPROVE' })).status).toBe(409);
    expect((await review(bad, { decision: 'REJECT' })).status).toBe(400);
    const reason = 'El enlace lleva a otro sitio.';
    expect((await review(bad, { decision: 'REJECT', reason })).status).toBe(204);
    expect(await listingStatus(bad)).toEqual({ status: 'REJECTED', status_reason: reason });
  });

  it('las de un negocio sin verificar esperan a su aprobación', async () => {
    const ready = await readyBusiness();
    const id = await createListing(ready);
    const list = await api<{ items: { id: string }[] }>(reviewer, 'GET', 'admin/listings');
    expect(list.json.items.map((item) => item.id)).not.toContain(id);
    expect(
      (await api(reviewer, 'POST', `admin/listings/${id}/decision`, { decision: 'APPROVE' }))
        .status,
    ).toBe(409);
  });
});

describe('incorporación asistida (CA-07 y CA-10)', () => {
  const create = async () =>
    (
      await api<AdminOrganization>(reviewer, 'POST', 'admin/organizations', {
        name: 'Asistida',
        type: 'COMPANY',
      })
    ).json;
  const invite = (org: string, email: string) =>
    api(reviewer, 'POST', `admin/organizations/${org}/owner-invitation`, { email });
  async function join(who: Person) {
    const { items } = (await api<{ items: ReceivedInvitation[] }>(who, 'GET', 'invitations')).json;
    return (await api(who, 'POST', `invitations/${items[0]!.id}/accept`)).status;
  }

  it('la plataforma carga datos hasta que el propietario acepta', async () => {
    const org = await create();
    expect(org).toMatchObject({ ownerAccepted: false, hasOwner: false, ownerInvitation: null });
    const path = `orgs/${org.id}`;
    expect((await api<Organization>(reviewer, 'GET', path)).json).toMatchObject({
      role: null,
      ownerAccepted: false,
      permissions: ['business.manage', 'imports.run', 'listings.edit'],
    });
    const { json: business, status } = await api<Business>(
      reviewer,
      'POST',
      `${path}/businesses`,
      businessInput(),
    );
    expect(status).toBe(201);
    const businessPath = `${path}/businesses/${business.id}`;
    await api(reviewer, 'PUT', `${businessPath}/coverage`, { type: 'CITY', cityId: city });
    const listing = await api<{ id: string }>(
      reviewer,
      'POST',
      `${path}/listings`,
      listingInput(business.id),
    );
    expect(listing.status).toBe(201);
    const listingPath = `${path}/listings/${listing.json.id}`;

    // Preparar no es publicar, ni administrar la organización.
    expect((await api(reviewer, 'POST', `${listingPath}/publish`, {})).status).toBe(403);
    expect((await api(reviewer, 'POST', `${businessPath}/archive`, {})).status).toBe(403);
    expect((await api(reviewer, 'PUT', `${path}/legal-info`, legalInfo())).status).toBe(403);
    expect((await api(reviewer, 'GET', `${path}/invitations`)).status).toBe(403);
    expect((await api(reviewer, 'POST', `${businessPath}/verification`, {})).status).toBe(409);

    const boss = await person();
    expect((await invite(org.id, boss.email)).status).toBe(204);
    expect(inbox.messages[0]!.text).toContain('«Asistida»');
    expect(
      (await api<AdminOrganization>(reviewer, 'GET', `admin/organizations/${org.id}`)).json
        .ownerInvitation,
    ).toMatchObject({ email: boss.email, expired: false });
    expect(await join(boss)).toBe(200);
    // Entró, pero no ha confirmado los datos legales: todavía no se publica.
    expect((await api(boss, 'POST', `${listingPath}/publish`, {})).status).toBe(409);
    expect((await api(boss, 'POST', `${businessPath}/verification`, {})).status).toBe(409);
    expect((await api(boss, 'PUT', `${path}/legal-info`, legalInfo())).status).toBe(200);
    expect((await api<Organization>(boss, 'GET', path)).json).toMatchObject({
      role: 'OWNER',
      ownerAccepted: true,
    });
    expect((await api(boss, 'POST', `${businessPath}/verification`, {})).status).toBe(200);
    expect((await api(boss, 'POST', `${listingPath}/publish`, {})).status).toBe(200);
    expect(await audits(org.id, 'organization.accepted')).toHaveLength(1);

    // Desde la aceptación la plataforma deja de entrar.
    for (const [method, target, body] of [
      ['GET', path, undefined],
      ['PUT', businessPath, businessInput({ name: 'Cambiado' })],
      ['PUT', listingPath, listingInput(business.id)],
    ] as const) {
      expect((await api(reviewer, method, target, body)).status, target).toBe(404);
    }
    const rows = await db.asOrganization(reviewer.id, org.id, (tx) =>
      tx.execute(sql`update listings set title = 'Cambiado' returning id`),
    );
    expect(rows.rows).toEqual([]);
    expect((await invite(org.id, 'otra@example.test')).status).toBe(409);
  });

  it('sin segundo factor, o sin ser de la plataforma, no se entra', async () => {
    const { id } = await create();
    for (const who of [await platformAdmin(false), await person({ verified: true })]) {
      expect((await api(who, 'GET', `orgs/${id}`)).status).toBe(404);
      expect((await api(who, 'POST', `orgs/${id}/businesses`, businessInput())).status).toBe(404);
    }
  });

  it('no entra a una organización con propietario, aunque sea administrador', async () => {
    const { org, path } = await readyBusiness();
    expect((await api(reviewer, 'GET', `orgs/${org}`)).status).toBe(404);
    expect((await api(reviewer, 'PUT', path, businessInput())).status).toBe(404);
  });

  it('invitar a otro correo anula el enlace anterior', async () => {
    const { id } = await create();
    const [first, second] = [await person(), await person()];
    await invite(id, first.email);
    await invite(id, second.email);
    const received = await api<{ items: unknown[] }>(first, 'GET', 'invitations');
    expect(received.json.items).toEqual([]);
    expect(await join(second)).toBe(200);
    expect((await invite(id, first.email)).status).toBe(409);
  });

  it('busca organizaciones y cambia el límite con motivo', async () => {
    const id = await createOrganization();
    const name = `Límite ${id}`;
    await owner.query('update organizations set name = $1 where id = $2', [name, id]);
    const search = async (q: string) =>
      (
        await api<{ items: { id: string }[] }>(
          reviewer,
          'GET',
          `admin/organizations?q=${encodeURIComponent(q)}`,
        )
      ).json.items.map((item) => item.id);
    expect(await search(id.toUpperCase())).toEqual([id]);
    expect(await search('%')).not.toContain(id);

    const path = `admin/organizations/${id}`;
    expect(
      (await api(reviewer, 'PUT', `${path}/listing-limit`, { listingLimit: 200 })).status,
    ).toBe(400);
    const body = { listingLimit: 200, reason: 'Programa Fundadores' };
    expect((await api(reviewer, 'PUT', `${path}/listing-limit`, body)).status).toBe(204);
    expect((await api<AdminOrganization>(reviewer, 'GET', path)).json.listingLimit).toBe(200);
    expect(await audits(id, 'organization.listing_limit_changed')).toEqual([
      { actor_type: 'PLATFORM', changes: { from: 10, to: 200, reason: body.reason } },
    ]);
  });
});
