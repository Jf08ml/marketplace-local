import { randomBytes, randomUUID } from 'node:crypto';
import type { Branch, Business, SaveBranchInput, SaveBusinessInput } from '@marketplace/contracts';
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
  'neiva' | 'medellin' | 'altico' | 'plomeria' | 'pintura' | 'inactive' | 'ferreteria',
  string
>;

interface Person {
  id: string;
  cookie: string;
}
interface Panel {
  owner: Person;
  orgId: string;
}

// Punto público de Neiva (parque Santander) y una dirección inventada.
const POSITION = { latitude: 2.92735, longitude: -75.28942 };
const SECRET = 'Dirección reservada 123';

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

async function panel(): Promise<Panel> {
  const orgId = await createOrganization();
  return { orgId, owner: await person(orgId, 'OWNER') };
}

async function api<T = Business>(
  who: Person,
  orgId: string,
  method: string,
  path = '',
  body?: unknown,
) {
  const response = await fetch(`${base}/api/v1/orgs/${orgId}/businesses${path}`, {
    method,
    headers: {
      'content-type': 'application/json',
      origin: 'http://localhost:3000',
      cookie: who.cookie,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  return { status: response.status, json: (text ? JSON.parse(text) : null) as T & Problem };
}
interface Problem {
  detail?: string;
  fields?: string[];
}

const business = (overrides: Partial<SaveBusinessInput> = {}): SaveBusinessInput => ({
  name: `Negocio ${randomBytes(4).toString('hex')}`,
  description: null,
  whatsappPhone: '+573000000000',
  publicPhone: null,
  primaryCategoryId: ids.plomeria,
  otherCategoryIds: [],
  ...overrides,
});
const branch = (
  overrides: Partial<Omit<SaveBranchInput, 'location'>> = {},
  location: Partial<SaveBranchInput['location']> = {},
): SaveBranchInput => ({
  name: 'Sede principal',
  phone: null,
  whatsappPhone: null,
  openingHours: { mon: [{ open: '08:00', close: '12:00' }] },
  isPrimary: false,
  status: 'ACTIVE',
  location: {
    cityId: ids.neiva,
    neighborhoodId: ids.altico,
    address: SECRET,
    addressNotes: 'Nota reservada',
    position: POSITION,
    visibility: 'PUBLIC',
    ...location,
  },
  ...overrides,
});

async function created(who: Panel, input = business()): Promise<Business> {
  const { status, json } = await api(who.owner, who.orgId, 'POST', '', input);
  expect(status, JSON.stringify(json)).toBe(201);
  return json;
}
async function withBranch(who: Panel, input = branch()) {
  const { id } = await created(who);
  const { status, json } = await api(who.owner, who.orgId, 'POST', `/${id}/branches`, input);
  expect(status, JSON.stringify(json)).toBe(201);
  return { business: json, branch: json.branches[0] as Branch };
}
const activate = (id: string, status = 'ACTIVE') =>
  owner.query('update businesses set status = $1 where id = $2', [status, id]);
const publicLocations = (businessId: string) =>
  db.asPublic(async (tx) => {
    const { rows } = await tx.execute(sql`
      select branch_id, visibility, address, address_notes, neighborhood_id,
        st_y(position::geometry) as latitude, st_x(position::geometry) as longitude
      from pub.business_locations where business_id = ${businessId}`);
    return rows;
  });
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
    (select id from categories where slug = 'plomeria') as plomeria,
    (select id from categories where slug = 'pintura') as pintura,
    (select id from categories where slug = 'ferreterias-y-repuestos') as ferreteria,
    (select id from categories where slug = 'inmobiliarias-y-alquileres') as inactive`);
  ids = rows[0];
});

afterAll(async () => {
  await app?.close();
  await owner.end();
});

describe('negocios', () => {
  it('crea un borrador y lo edita sin cambiar su identificador web', async () => {
    const who = await panel();
    const draft = await created(who, business({ name: 'Ferretería El Ñandú' }));
    expect(draft).toMatchObject({
      slug: 'ferreteria-el-nandu',
      status: 'DRAFT',
      primaryCategoryId: ids.plomeria,
      branches: [],
      privateBase: null,
    });
    const change = business({
      name: 'Otro nombre',
      primaryCategoryId: ids.pintura,
      otherCategoryIds: [ids.plomeria],
    });
    const { status, json } = await api(who.owner, who.orgId, 'PUT', `/${draft.id}`, change);
    expect(status).toBe(200);
    expect(json).toMatchObject({ ...change, slug: 'ferreteria-el-nandu' });
    const list = await api<{ items: unknown[] }>(who.owner, who.orgId, 'GET');
    expect(list.json.items).toEqual([
      { id: draft.id, name: 'Otro nombre', slug: 'ferreteria-el-nandu', status: 'DRAFT' },
    ]);
  });

  it('dos organizaciones pueden usar el mismo nombre', async () => {
    const name = `Repetido ${randomBytes(4).toString('hex')}`;
    const [first, second] = [
      await created(await panel(), business({ name })),
      await created(await panel(), business({ name })),
    ];
    expect(second.slug).toMatch(new RegExp(`^${first.slug}-[0-9a-f]{6}$`));
  });

  it('rechaza categorías inactivas, desconocidas o repetidas', async () => {
    const who = await panel();
    const post = async (input: Partial<SaveBusinessInput>) =>
      (await api(who.owner, who.orgId, 'POST', '', business(input))).status;
    expect(await post({ primaryCategoryId: ids.inactive })).toBe(400);
    expect(await post({ otherCategoryIds: [randomUUID()] })).toBe(400);
    expect(await post({ otherCategoryIds: [ids.plomeria] })).toBe(400);
  });

  it('solo un propietario archiva, y un negocio archivado ya no cambia', async () => {
    const who = await panel();
    const { business: saved, branch: main } = await withBranch(who);
    const admin = await person(who.orgId, 'ADMIN');
    expect((await api(admin, who.orgId, 'POST', `/${saved.id}/archive`)).status).toBe(403);
    await activate(saved.id, 'SUSPENDED');
    expect((await api(who.owner, who.orgId, 'POST', `/${saved.id}/archive`)).status).toBe(409);
    await activate(saved.id);
    expect((await api(who.owner, who.orgId, 'POST', `/${saved.id}/archive`)).status).toBe(204);

    const edits = [
      ['PUT', `/${saved.id}`, business()],
      ['POST', `/${saved.id}/branches`, branch({ name: 'Otra' })],
      ['PUT', `/${saved.id}/branches/${main.id}`, branch()],
      ['DELETE', `/${saved.id}/private-base`],
    ] as const;
    for (const [method, path, body] of edits) {
      const { status } = await api(who.owner, who.orgId, method, path, body);
      expect(status, `${method} ${path}`).toBe(409);
    }
    const list = await api<{ items: unknown[] }>(who.owner, who.orgId, 'GET');
    expect(list.json.items).toEqual([]);
    const { rows } = await owner.query(
      "select changes from audit_logs where action = 'business.archived' and target_id = $1",
      [saved.id],
    );
    expect(rows).toEqual([{ changes: { from: 'ACTIVE' } }]);
  });
});

describe('sucursales', () => {
  it('la primera es la principal y solo hay una', async () => {
    const who = await panel();
    const { business: saved, branch: first } = await withBranch(who);
    expect(first).toMatchObject({ ...branch(), isPrimary: true });
    const path = `/${saved.id}/branches`;
    const added = await api(who.owner, who.orgId, 'POST', path, branch({ name: 'Norte' }));
    const north = added.json.branches.find((item) => item.name === 'Norte')!;
    expect(north.isPrimary).toBe(false);

    const changed = await api(
      who.owner,
      who.orgId,
      'PUT',
      `${path}/${north.id}`,
      branch({ name: 'Norte', isPrimary: true }),
    );
    expect(changed.json.branches.filter((item) => item.isPrimary).map((item) => item.id)).toEqual([
      north.id,
    ]);
    // Guardar sin la marca no deja al negocio sin principal.
    const kept = await api(
      who.owner,
      who.orgId,
      'PUT',
      `${path}/${north.id}`,
      branch({ name: 'Norte' }),
    );
    expect(kept.json.branches[0]).toMatchObject({ id: north.id, isPrimary: true });
  });

  it('conserva una sola principal con cambios simultáneos', async () => {
    const who = await panel();
    const { id } = await created(who);
    const results = await Promise.all(
      ['A1', 'B2', 'C3', 'D4'].map((name) =>
        api(who.owner, who.orgId, 'POST', `/${id}/branches`, branch({ name, isPrimary: true })),
      ),
    );
    expect(results.map((result) => result.status)).toEqual([201, 201, 201, 201]);
    const { json } = await api(who.owner, who.orgId, 'GET', `/${id}`);
    expect(json.branches).toHaveLength(4);
    expect(json.branches.filter((item) => item.isPrimary)).toHaveLength(1);
  });

  it('rechaza nombre repetido, ciudad sin operación y barrio de otra ciudad', async () => {
    const who = await panel();
    const { business: saved } = await withBranch(who);
    const post = (input: SaveBranchInput) =>
      api(who.owner, who.orgId, 'POST', `/${saved.id}/branches`, input);
    expect((await post(branch())).status).toBe(409);
    const name = { name: 'Otra' };
    expect((await post(branch(name, { cityId: ids.medellin }))).status).toBe(400);
    expect((await post(branch(name, { neighborhoodId: randomUUID() }))).status).toBe(400);
  });

  it.each([
    ['pública sin punto', { position: null }, 'location.position'],
    ['pública sin dirección', { address: null }, 'location.address'],
    [
      'aproximada sin barrio',
      { visibility: 'APPROXIMATE', neighborhoodId: null },
      'location.neighborhoodId',
    ],
    [
      'coordenadas invertidas',
      { position: { latitude: -75.28, longitude: 2.92 } },
      'location.position.latitude',
    ],
  ] as const)('rechaza una ubicación %s', async (_, location, field) => {
    const who = await panel();
    const { id } = await created(who);
    const { status, json } = await api(
      who.owner,
      who.orgId,
      'POST',
      `/${id}/branches`,
      branch({}, location),
    );
    expect(status).toBe(400);
    expect(json.fields).toContain(field);
  });

  it.each([
    [[{ open: '12:00', close: '08:00' }]],
    [
      [
        { open: '08:00', close: '12:00' },
        { open: '11:00', close: '18:00' },
      ],
    ],
    [[{ open: '8:00', close: '12:00' }]],
    [[]],
  ])('rechaza el horario %j', async (monday) => {
    const who = await panel();
    const { id } = await created(who);
    const input = branch({ openingHours: { mon: monday } });
    const { status } = await api(who.owner, who.orgId, 'POST', `/${id}/branches`, input);
    expect(status).toBe(400);
  });
});

describe('ubicación privada (CA-08)', () => {
  it('publica la dirección y el punto solo si es pública', async () => {
    const who = await panel();
    const { business: saved, branch: main } = await withBranch(who);
    expect(await publicLocations(saved.id), 'borrador').toEqual([]);
    await activate(saved.id);
    expect(await publicLocations(saved.id)).toEqual([
      {
        branch_id: main.id,
        visibility: 'PUBLIC',
        address: SECRET,
        address_notes: 'Nota reservada',
        neighborhood_id: ids.altico,
        ...POSITION,
      },
    ]);
  });

  it('una aproximada entrega el centro del barrio, nunca el punto ni la dirección', async () => {
    const who = await panel();
    const { business: saved, branch: main } = await withBranch(
      who,
      branch({}, { visibility: 'APPROXIMATE' }),
    );
    await activate(saved.id);
    const expected = {
      branch_id: main.id,
      visibility: 'APPROXIMATE',
      address: null,
      address_notes: null,
      neighborhood_id: ids.altico,
    };
    const center = async () =>
      (await owner.query('select center from neighborhoods where id = $1', [ids.altico])).rows[0]
        .center;
    const original = await center();
    await owner.query('update neighborhoods set center = null where id = $1', [ids.altico]);
    // Sin centro sale sin punto, no con el exacto.
    expect(await publicLocations(saved.id)).toEqual([
      { ...expected, latitude: null, longitude: null },
    ]);
    await owner.query(
      'update neighborhoods set center = st_setsrid(st_makepoint(-75.28, 2.93), 4326) where id = $1',
      [ids.altico],
    );
    try {
      expect(await publicLocations(saved.id)).toEqual([
        { ...expected, latitude: 2.93, longitude: -75.28 },
      ]);
    } finally {
      await owner.query('update neighborhoods set center = $2 where id = $1', [
        ids.altico,
        original,
      ]);
    }
  });

  it('una oculta no aparece, y deja de aparecer al ocultarla', async () => {
    const who = await panel();
    const { business: saved, branch: main } = await withBranch(who);
    await activate(saved.id);
    expect(await publicLocations(saved.id)).toHaveLength(1);
    const hidden = branch({}, { visibility: 'HIDDEN' });
    const path = `/${saved.id}/branches/${main.id}`;
    expect((await api(who.owner, who.orgId, 'PUT', path, hidden)).status).toBe(200);
    expect(await publicLocations(saved.id)).toEqual([]);
    // Ninguna vista pública contiene la dirección ni el punto.
    const { rows: views } = await owner.query(
      "select table_name from information_schema.views where table_schema = 'pub'",
    );
    for (const { table_name: view } of views) {
      const { rows } = await owner.query(`select v::text as row from pub.${view} v`);
      const content = rows.map(({ row }) => row).join('\n');
      expect(content.includes(saved.id) && content.includes(SECRET), view).toBe(false);
    }
  });

  it('la base privada nunca es pública y se puede quitar', async () => {
    const who = await panel();
    const { id } = await created(who);
    const path = `/${id}/private-base`;
    const location = branch().location;
    expect((await api(who.owner, who.orgId, 'PUT', path, location)).status).toBe(400);
    const hidden = { ...location, visibility: 'HIDDEN' };
    expect((await api(who.owner, who.orgId, 'PUT', path, hidden)).json.privateBase).toEqual(hidden);
    const near = { ...location, visibility: 'APPROXIMATE' };
    expect((await api(who.owner, who.orgId, 'PUT', path, near)).json.privateBase).toEqual(near);
    // Aunque la API fallara, la base lo impide.
    await expect(
      owner.query("update business_locations set visibility = 'PUBLIC' where business_id = $1", [
        id,
      ]),
    ).rejects.toMatchObject({ constraint: 'business_locations_public_check' });
    expect((await api(who.owner, who.orgId, 'DELETE', path)).json.privateBase).toBeNull();
  });

  it('retira del público una sucursal inactiva y una organización suspendida', async () => {
    const who = await panel();
    const { business: saved, branch: main } = await withBranch(who);
    await activate(saved.id);
    const visible = () =>
      db.asPublic(async (tx) => {
        const { rows } = await tx.execute<{ n: number[] }>(sql`select array[
          (select count(*)::int from pub.businesses where id = ${saved.id}),
          (select count(*)::int from pub.business_categories where business_id = ${saved.id}),
          (select count(*)::int from pub.branches where business_id = ${saved.id}),
          (select count(*)::int from pub.business_locations where business_id = ${saved.id})] as n`);
        return rows[0]!.n;
      });
    expect(await visible()).toEqual([1, 1, 1, 1]);
    await owner.query("update branches set status = 'INACTIVE' where id = $1", [main.id]);
    expect(await visible()).toEqual([1, 1, 0, 0]);
    await owner.query("update branches set status = 'ACTIVE' where id = $1", [main.id]);
    await owner.query("update organizations set status = 'SUSPENDED' where id = $1", [who.orgId]);
    expect(await visible()).toEqual([0, 0, 0, 0]);
  });
});

describe('aislamiento', () => {
  const run = (who: Panel, statement: SQL, actor = who.owner) =>
    db.asOrganization(actor.id, who.orgId, async (tx) => (await tx.execute(statement)).rows);

  it('responde 404 ante un negocio o sucursal de otra organización, aunque sea público', async () => {
    const [mine, other] = [await panel(), await panel()];
    const own = await withBranch(mine);
    const foreign = await withBranch(other);
    await activate(foreign.business.id);
    const attempts = [
      ['GET', `/${foreign.business.id}`],
      ['PUT', `/${foreign.business.id}`, business()],
      ['POST', `/${foreign.business.id}/archive`],
      ['POST', `/${foreign.business.id}/branches`, branch({ name: 'Intrusa' })],
      ['PUT', `/${foreign.business.id}/branches/${foreign.branch.id}`, branch()],
      ['PUT', `/${own.business.id}/branches/${foreign.branch.id}`, branch({ isPrimary: true })],
      [
        'PUT',
        `/${foreign.business.id}/private-base`,
        { ...branch().location, visibility: 'HIDDEN' },
      ],
    ] as const;
    for (const [method, path, body] of attempts) {
      const { status } = await api(mine.owner, mine.orgId, method, path, body);
      expect(status, `${method} ${path}`).toBe(404);
    }
    // El intento fallido no dejó al negocio propio sin sucursal principal.
    const { json } = await api(mine.owner, mine.orgId, 'GET', `/${own.business.id}`);
    expect(json.branches[0]!.isPrimary).toBe(true);
    const list = await api<{ items: { id: string }[] }>(mine.owner, mine.orgId, 'GET');
    expect(list.json.items.map((item) => item.id)).toEqual([own.business.id]);
  });

  it('un empleado consulta, pero ni la API ni la base le dejan escribir', async () => {
    const who = await panel();
    const { business: saved } = await withBranch(who);
    const employee = await person(who.orgId, 'EMPLOYEE');
    expect((await api(employee, who.orgId, 'GET', `/${saved.id}`)).status).toBe(200);
    expect((await api(employee, who.orgId, 'POST', '', business())).status).toBe(403);
    expect((await api(employee, who.orgId, 'PUT', `/${saved.id}`, business())).status).toBe(403);
    expect(
      await run(
        who,
        sql`update branches set name = 'X', updated_by = ${employee.id} returning id`,
        employee,
      ),
    ).toEqual([]);
    await denied(
      run(
        who,
        sql`insert into business_categories (organization_id, business_id, category_id)
          values (${who.orgId}, ${saved.id}, ${ids.ferreteria})`,
        employee,
      ),
    );
  });

  it('la base impide cambiar estado, identificador u organización y suplantar al autor', async () => {
    const [who, other] = [await panel(), await panel()];
    const { business: saved } = await withBranch(who);
    const foreign = await created(other);
    await denied(run(who, sql`update businesses set status = 'ACTIVE'`));
    await denied(run(who, sql`update businesses set slug = 'otro'`));
    await denied(run(who, sql`update business_locations set business_id = ${foreign.id}`));
    await denied(run(who, sql`delete from businesses`));
    await denied(run(who, sql`delete from branches`));
    await denied(
      run(
        who,
        sql`insert into businesses (organization_id, name, slug, created_by, updated_by)
        values (${who.orgId}, 'Suplantado', 'suplantado', ${other.owner.id}, ${other.owner.id})`,
      ),
    );
    await denied(
      run(
        who,
        sql`insert into business_locations (organization_id, business_id, city_id)
        values (${who.orgId}, ${foreign.id}, ${ids.neiva})`,
      ),
    );
    // Ni siquiera la conexión dueña puede mezclar dos organizaciones.
    await expect(
      owner.query(
        "insert into branches (organization_id, business_id, name) values ($1, $2, 'Mezclada')",
        [other.orgId, saved.id],
      ),
    ).rejects.toMatchObject({ constraint: 'branches_business_fk' });
  });

  it('el público y el worker no leen las tablas; la plataforma no escribe', async () => {
    const who = await panel();
    const job = await createJob(who.orgId, 'RUNNING');
    for (const table of ['businesses', 'business_categories', 'branches', 'business_locations']) {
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
