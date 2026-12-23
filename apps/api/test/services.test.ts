import { randomBytes, randomUUID } from 'node:crypto';
import type { Business, Coverage, ServiceProfile, ServiceType } from '@marketplace/contracts';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { sql, type SQL } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { DatabaseService } from '../src/database/database.service.js';
import { hashToken } from '../src/modules/auth/auth-crypto.js';
import {
  addMember,
  createJob,
  createOrganization,
  createUser,
  owner,
} from './isolation/fixtures.js';

let app: NestExpressApplication;
let base: string;
let db: DatabaseService;
let ids: Record<
  'neiva' | 'medellin' | 'altico' | 'otro' | 'plomeria' | 'fugas' | 'destape',
  string
>;

interface Person {
  id: string;
  cookie: string;
}
interface Panel {
  owner: Person;
  orgId: string;
  businessId: string;
}
const TABLES = ['service_profiles', 'service_profile_types', 'service_coverage_areas'];
// Punto público de Neiva (parque Santander).
const CENTER = { latitude: 2.92735, longitude: -75.28942 };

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

async function send(who: Person, orgId: string, method: string, path: string, body?: unknown) {
  const response = await fetch(`${base}/api/v1/orgs/${orgId}/businesses${path}`, {
    method,
    headers: {
      'content-type': 'application/json',
      origin: 'http://localhost:3000',
      cookie: who.cookie,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return {
    status: response.status,
    json: (await response.json().catch(() => null)) as Business & { fields?: string[] },
  };
}

async function panel(): Promise<Panel> {
  const orgId = await createOrganization();
  const boss = await person(orgId, 'OWNER');
  const { status, json } = await send(boss, orgId, 'POST', '', {
    name: `Técnico ${randomBytes(4).toString('hex')}`,
    description: null,
    whatsappPhone: null,
    publicPhone: null,
    primaryCategoryId: ids.plomeria,
    otherCategoryIds: [],
  });
  expect(status).toBe(201);
  return { orgId, owner: boss, businessId: json.id };
}

const profile = (overrides: Partial<ServiceProfile> = {}): ServiceProfile => ({
  headline: 'Plomería a domicilio',
  bio: null,
  yearsExperience: 5,
  acceptsRequests: true,
  providesWarranty: null,
  serviceTypeIds: [ids.fugas, ids.destape],
  ...overrides,
});
const radius = (): Coverage => ({
  type: 'RADIUS',
  cityId: ids.neiva,
  center: CENTER,
  radiusM: 3000,
});
const put = (who: Panel, path: 'service-profile' | 'coverage', body: unknown, by = who.owner) =>
  send(by, who.orgId, 'PUT', `/${who.businessId}/${path}`, body);
const remove = (who: Panel, path: 'service-profile' | 'coverage', by = who.owner) =>
  send(by, who.orgId, 'DELETE', `/${who.businessId}/${path}`);
const activate = (id: string, status = 'ACTIVE') =>
  owner.query('update businesses set status = $1 where id = $2', [status, id]);
const visible = (view: string, businessId: string) =>
  db.asPublic(
    async (tx) =>
      (
        await tx.execute(
          sql`select * from pub.${sql.identifier(view)} where business_id = ${businessId}`,
        )
      ).rows,
  );
const denied = (work: Promise<unknown>) =>
  expect(work).rejects.toMatchObject({ cause: { code: '42501' } });

beforeAll(async () => {
  const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = module.createNestApplication<NestExpressApplication>({ logger: false });
  configureApp(app);
  await app.listen(0, '127.0.0.1');
  base = await app.getUrl();
  db = app.get(DatabaseService);
  const { rows } = await owner.query(`select
    (select id from cities where slug = 'neiva') as neiva,
    (select id from cities where slug = 'medellin') as medellin,
    (select id from neighborhoods where slug = 'altico') as altico,
    (select id from neighborhoods where slug <> 'altico' order by slug limit 1) as otro,
    (select id from categories where slug = 'plomeria') as plomeria,
    (select id from service_types where slug = 'reparacion-de-fugas') as fugas,
    (select id from service_types where slug = 'destape-de-canerias') as destape`);
  ids = rows[0];
});

afterAll(async () => {
  await app?.close();
  await owner.end();
});

describe('tipos de servicio', () => {
  it('entrega sin sesión los activos de categorías activas que admiten servicios', async () => {
    const list = async () => {
      const response = await fetch(`${base}/api/v1/public/service-types`);
      expect(response.status).toBe(200);
      return ((await response.json()) as { items: ServiceType[] }).items;
    };
    expect(await list()).toContainEqual({
      id: ids.fugas,
      categoryId: ids.plomeria,
      name: 'Reparación de fugas',
      slug: 'reparacion-de-fugas',
    });
    const { rows } = await owner.query(`select t.slug from service_types t
      join categories c on c.id = t.category_id where not 'SERVICE' = any(c.allowed_listing_types)`);
    expect(rows).toEqual([]);

    await owner.query('update categories set is_active = false where id = $1', [ids.plomeria]);
    try {
      expect((await list()).some((type) => type.categoryId === ids.plomeria)).toBe(false);
    } finally {
      await owner.query('update categories set is_active = true where id = $1', [ids.plomeria]);
    }
  });
});

describe('perfil de servicios', () => {
  it('se crea, se reemplaza y se quita', async () => {
    const who = await panel();
    expect((await put(who, 'service-profile', profile())).json.serviceProfile).toEqual(profile());
    const change = profile({
      headline: null,
      yearsExperience: 0,
      providesWarranty: false,
      acceptsRequests: false,
      serviceTypeIds: [ids.destape],
    });
    expect((await put(who, 'service-profile', change)).json.serviceProfile).toEqual(change);
    expect((await remove(who, 'service-profile')).json.serviceProfile).toBeNull();
    const { rows } = await owner.query(
      'select 1 from service_profile_types where organization_id = $1',
      [who.orgId],
    );
    expect(rows).toEqual([]);
  });

  it('rechaza servicios desconocidos, retirados o repetidos y una experiencia imposible', async () => {
    const who = await panel();
    const status = async (input: Partial<ServiceProfile>) =>
      (await put(who, 'service-profile', profile(input))).status;
    expect(await status({ serviceTypeIds: [randomUUID()] })).toBe(400);
    expect(await status({ serviceTypeIds: [ids.fugas, ids.fugas] })).toBe(400);
    expect(await status({ serviceTypeIds: [] })).toBe(400);
    expect(await status({ yearsExperience: 81 })).toBe(400);
    await owner.query('update service_types set is_active = false where id = $1', [ids.fugas]);
    try {
      expect(await status({})).toBe(400);
    } finally {
      await owner.query('update service_types set is_active = true where id = $1', [ids.fugas]);
    }
  });

  it('dos guardados simultáneos no se mezclan', async () => {
    const who = await panel();
    const options = [profile({ serviceTypeIds: [ids.fugas] }), profile({ headline: 'Otra frase' })];
    const results = await Promise.all(options.map((body) => put(who, 'service-profile', body)));
    expect(results.map(({ status }) => status)).toEqual([200, 200]);
    const { json } = await send(who.owner, who.orgId, 'GET', `/${who.businessId}`);
    expect(options).toContainEqual(json.serviceProfile);
  });
});

describe('cobertura', () => {
  it('guarda ciudad, barrios o radio, y cada una reemplaza a la anterior', async () => {
    const who = await panel();
    const city: Coverage = { type: 'CITY', cityId: ids.neiva };
    expect((await put(who, 'coverage', city)).json.coverage).toEqual(city);
    const places = await put(who, 'coverage', {
      type: 'NEIGHBORHOOD',
      cityId: ids.neiva,
      neighborhoodIds: [ids.altico, ids.otro],
    });
    const coverage = places.json.coverage as Extract<Coverage, { type: 'NEIGHBORHOOD' }>;
    expect(new Set(coverage.neighborhoodIds)).toEqual(new Set([ids.altico, ids.otro]));
    expect((await put(who, 'coverage', radius())).json.coverage).toEqual(radius());
    expect((await remove(who, 'coverage')).json.coverage).toBeNull();
  });

  it('admite todos los barrios de Neiva', async () => {
    const who = await panel();
    const { rows } = await owner.query('select id from neighborhoods where city_id = $1', [
      ids.neiva,
    ]);
    const { status } = await put(who, 'coverage', {
      type: 'NEIGHBORHOOD',
      cityId: ids.neiva,
      neighborhoodIds: rows.map((row) => row.id),
    });
    expect(status).toBe(200);
  });

  it('rechaza ciudad sin operación, barrio desconocido o repetido y radio fuera de rango', async () => {
    const who = await panel();
    const barrios = (neighborhoodIds: string[]) => ({
      type: 'NEIGHBORHOOD',
      cityId: ids.neiva,
      neighborhoodIds,
    });
    for (const body of [
      { type: 'CITY', cityId: ids.medellin },
      barrios([ids.altico, randomUUID()]),
      barrios([ids.altico, ids.altico]),
      barrios([]),
      { ...radius(), radiusM: 499 },
      { ...radius(), radiusM: 50_001 },
      { ...radius(), center: { latitude: -75.2, longitude: 2.9 } },
      { type: 'RADIUS', cityId: ids.neiva },
    ]) {
      expect((await put(who, 'coverage', body)).status, JSON.stringify(body)).toBe(400);
    }
  });

  it('un radio nunca publica su centro ni su distancia (CA-08)', async () => {
    const who = await panel();
    await put(who, 'coverage', radius());
    await put(who, 'service-profile', profile());
    expect(await visible('service_coverage_areas', who.businessId), 'borrador').toEqual([]);
    expect(await visible('service_profiles', who.businessId), 'borrador').toEqual([]);
    expect(await visible('service_profile_types', who.businessId), 'borrador').toEqual([]);
    await activate(who.businessId);
    expect(await visible('service_coverage_areas', who.businessId)).toEqual([
      {
        business_id: who.businessId,
        area_type: 'RADIUS',
        city_id: ids.neiva,
        neighborhood_id: null,
      },
    ]);
    expect(await visible('service_profiles', who.businessId)).toHaveLength(1);
    expect(await visible('service_profile_types', who.businessId)).toHaveLength(2);
    await owner.query("update organizations set status = 'SUSPENDED' where id = $1", [who.orgId]);
    for (const table of TABLES) expect(await visible(table, who.businessId), table).toEqual([]);
  });
});

describe('aislamiento', () => {
  const run = (who: Panel, statement: SQL, actor = who.owner) =>
    db.asOrganization(actor.id, who.orgId, async (tx) => (await tx.execute(statement)).rows);

  it('responde 404 ante un negocio ajeno y 409 ante uno archivado', async () => {
    const [mine, other] = [await panel(), await panel()];
    await put(other, 'coverage', radius());
    const intruder = { ...mine, businessId: other.businessId };
    const attempts = (who: Panel) =>
      Promise.all([
        put(who, 'service-profile', profile()),
        remove(who, 'service-profile'),
        put(who, 'coverage', radius()),
        remove(who, 'coverage'),
      ]).then((results) => results.map(({ status }) => status));
    expect(await attempts(intruder)).toEqual([404, 404, 404, 404]);
    await activate(mine.businessId, 'ARCHIVED');
    expect(await attempts(mine)).toEqual([409, 409, 409, 409]);
    const { json } = await send(other.owner, other.orgId, 'GET', `/${other.businessId}`);
    expect(json.coverage).toEqual(radius());
  });

  it('un empleado consulta, pero ni la API ni la base le dejan escribir', async () => {
    const who = await panel();
    await put(who, 'service-profile', profile());
    await put(who, 'coverage', radius());
    const employee = await person(who.orgId, 'EMPLOYEE');
    expect((await send(employee, who.orgId, 'GET', `/${who.businessId}`)).status).toBe(200);
    expect((await put(who, 'service-profile', profile(), employee)).status).toBe(403);
    expect((await remove(who, 'coverage', employee)).status).toBe(403);
    for (const table of TABLES) {
      const rows = await run(
        who,
        sql`delete from ${sql.identifier(table)} returning organization_id`,
        employee,
      );
      expect(rows, table).toEqual([]);
    }
    await denied(
      run(
        who,
        sql`insert into service_coverage_areas (organization_id, business_id, area_type, city_id)
          values (${who.orgId}, ${who.businessId}, 'CITY', ${ids.neiva})`,
        employee,
      ),
    );
  });

  it('la base impide leer, borrar o mezclar datos de otra organización', async () => {
    const [who, other] = [await panel(), await panel()];
    for (const each of [who, other]) {
      await put(each, 'service-profile', profile());
      await put(each, 'coverage', radius());
    }
    for (const table of TABLES) {
      const rows = await run(who, sql`select organization_id from ${sql.identifier(table)}`);
      expect(new Set(rows.map((row) => row.organization_id)), table).toEqual(new Set([who.orgId]));
      await denied(run(who, sql`update ${sql.identifier(table)} set organization_id = null`));
    }
    await denied(
      run(
        who,
        sql`insert into service_coverage_areas (organization_id, business_id, area_type, city_id)
          values (${who.orgId}, ${other.businessId}, 'CITY', ${ids.neiva})`,
      ),
    );
    const { rows } = await owner.query('select id from service_profiles where business_id = $1', [
      other.businessId,
    ]);
    await denied(
      run(
        who,
        sql`insert into service_profile_types (organization_id, service_profile_id, service_type_id)
          values (${who.orgId}, ${rows[0].id}, ${ids.fugas})`,
      ),
    );
    await denied(run(who, sql`update service_types set name = 'X'`));
  });

  it('el público y el worker no leen las tablas; la plataforma no escribe', async () => {
    const who = await panel();
    const job = await createJob(who.orgId, 'RUNNING');
    for (const table of TABLES) {
      const read = sql`select 1 from public.${sql.identifier(table)}`;
      await denied(db.asPublic((tx) => tx.execute(read)));
      await denied(db.asJob(job, (tx) => tx.execute(read)));
      // Solo un administrador de la plataforma ve filas, y nunca escribe.
      expect((await db.asPlatform(who.owner.id, (tx) => tx.execute(read))).rows).toEqual([]);
      const erase = sql`delete from public.${sql.identifier(table)}`;
      await denied(db.asPlatform(who.owner.id, (tx) => tx.execute(erase)));
    }
  });
});
