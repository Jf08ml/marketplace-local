import { randomBytes, randomInt, randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { ROLE_PERMISSIONS } from '@marketplace/contracts';
import { sql, type SQL } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { createOpenApiDocument } from '../src/common/openapi.js';
import { ENV, type Env } from '../src/config/env.js';
import { configureApp } from '../src/configure-app.js';
import { DatabaseService } from '../src/database/database.service.js';
import { hashToken } from '../src/modules/auth/auth-crypto.js';
import { addMember, createUser, owner } from './isolation/fixtures.js';

let app: NestExpressApplication;
let base: string;
let db: DatabaseService;
let neivaId: string;

interface Person {
  id: string;
  cookie: string;
}

async function person(): Promise<Person> {
  const id = await createUser();
  const token = randomBytes(32).toString('base64url');
  await owner.query(
    "insert into sessions (user_id, token_hash, expires_at) values ($1, $2, now() + interval '1 hour')",
    [id, hashToken(token)],
  );
  return { id, cookie: `session=${token}` };
}

async function api(who: Person | null, method: string, path: string, body?: unknown) {
  const response = await fetch(`${base}/api/v1/orgs${path}`, {
    method,
    headers: {
      'content-type': 'application/json',
      origin: 'http://localhost:3000',
      ...(who && { cookie: who.cookie }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  return {
    status: response.status,
    json: text ? JSON.parse(text) : null,
    headers: response.headers,
  };
}

const newOrganization = (documentNumber = String(randomInt(100_000_000, 999_999_999))) => ({
  name: 'Organización de prueba',
  type: 'COMPANY',
  legalInfo: {
    legalName: 'Prueba S.A.S.',
    documentType: 'NIT',
    documentNumber,
    notificationAddress: 'Dirección de prueba 1',
    notificationCityId: neivaId,
    phone: '+573000000000',
  },
});

async function organizationOf(who: Person): Promise<string> {
  const { status, json } = await api(who, 'POST', '', newOrganization());
  expect(status, JSON.stringify(json)).toBe(201);
  return json.id;
}

async function join(orgId: string, role: string): Promise<Person & { memberId: string }> {
  const who = await person();
  await addMember(orgId, who.id, role);
  return { ...who, memberId: await memberId(orgId, who.id) };
}

async function memberId(orgId: string, userId: string): Promise<string> {
  const { rows } = await owner.query(
    'select id from memberships where organization_id = $1 and user_id = $2',
    [orgId, userId],
  );
  return rows[0].id;
}

const rolesOf = async (orgId: string) =>
  (
    await owner.query(
      `select r.code from memberships m join roles r on r.id = m.role_id
       where m.organization_id = $1 and m.status = 'ACTIVE' order by 1`,
      [orgId],
    )
  ).rows.map((row) => row.code);

beforeAll(async () => {
  const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = module.createNestApplication<NestExpressApplication>({ logger: false });
  configureApp(app);
  await app.listen(0, '127.0.0.1');
  base = await app.getUrl();
  db = app.get(DatabaseService);
  neivaId = (await owner.query("select id from cities where code = '41001'")).rows[0].id;
});

afterAll(async () => {
  await app?.close();
  await owner.end();
});

describe('alta de organización', () => {
  it('crea organización, datos legales, propietario y auditoría', async () => {
    const ana = await person();
    const { status, json, headers } = await api(ana, 'POST', '', newOrganization());
    expect(status).toBe(201);
    expect(headers.get('cache-control')).toBe('no-store');
    expect(json).toMatchObject({ role: 'OWNER', status: 'ACTIVE', listingLimit: 10 });
    expect([...json.permissions].sort()).toEqual([...ROLE_PERMISSIONS.OWNER].sort());

    const { rows } = await owner.query(
      `select o.owner_accepted_at is not null as accepted, a.action, a.actor_user_id, a.changes
       from organizations o join audit_logs a on a.organization_id = o.id where o.id = $1`,
      [json.id],
    );
    expect(rows).toEqual([
      { accepted: true, action: 'organization.created', actor_user_id: ana.id, changes: {} },
    ]);
    expect((await api(ana, 'GET', '')).json.items).toMatchObject([{ id: json.id, role: 'OWNER' }]);
  });

  it('no registra dos veces un documento, aunque se escriba distinto, ni deja restos', async () => {
    const digits = String(randomInt(100_000_000, 999_999_999));
    const [ana, beto] = await Promise.all([person(), person()]);
    expect((await api(ana, 'POST', '', newOrganization(digits))).status).toBe(201);
    const written = `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6)}-1`;
    const repeated = await api(beto, 'POST', '', newOrganization(written));
    expect(repeated.status).toBe(409);
    expect(JSON.stringify(repeated.json)).not.toContain(ana.id);
    expect((await api(beto, 'GET', '')).json.items).toEqual([]);
    const { rows } = await owner.query('select 1 from organizations where created_by = $1', [
      beto.id,
    ]);
    expect(rows).toEqual([]);
  });

  it('exige sesión y datos válidos', async () => {
    expect((await api(null, 'POST', '', newOrganization())).status).toBe(401);
    const invalid = newOrganization('12');
    invalid.legalInfo.phone = '3000000000';
    const { status, json } = await api(await person(), 'POST', '', invalid);
    expect(status).toBe(400);
    expect(json.fields).toEqual(expect.arrayContaining(['legalInfo.phone']));
  });

  it('rechaza una ciudad que no existe y no deja restos', async () => {
    const ana = await person();
    const unknown = newOrganization();
    unknown.legalInfo.notificationCityId = randomUUID();
    expect((await api(ana, 'POST', '', unknown)).status).toBe(400);
    expect((await api(ana, 'GET', '')).json.items).toEqual([]);
  });

  it('limita los intentos por cuenta', async () => {
    const ana = await person();
    const document = newOrganization();
    await api(await person(), 'POST', '', document);
    const statuses: number[] = [];
    for (let i = 0; i < 11; i += 1) statuses.push((await api(ana, 'POST', '', document)).status);
    expect(statuses).toEqual([...Array(10).fill(409), 429]);
  });
});

describe('acceso cruzado (CA-05)', () => {
  it('responde 404 en todas las rutas de una organización ajena, suspendida o inexistente', async () => {
    const [ana, beto] = await Promise.all([person(), person()]);
    const [orgA, orgB] = [await organizationOf(ana), await organizationOf(beto)];
    const target = await memberId(orgB, beto.id);
    const suspended = await organizationOf(ana);
    await owner.query("update organizations set status = 'SUSPENDED' where id = $1", [suspended]);

    for (const org of [orgB, randomUUID(), 'no-es-un-id', suspended]) {
      const answers = await Promise.all([
        api(ana, 'GET', `/${org}`),
        api(ana, 'GET', `/${org}/legal-info`),
        api(ana, 'GET', `/${org}/members`),
        api(ana, 'PATCH', `/${org}/members/${target}`, { role: 'EMPLOYEE' }),
        api(ana, 'POST', `/${org}/members/${target}/revoke`),
      ]);
      expect(
        answers.map((answer) => answer.status),
        org,
      ).toEqual([404, 404, 404, 404, 404]);
    }
    // Organización propia con un miembro de la ajena.
    expect((await api(ana, 'PATCH', `/${orgA}/members/${target}`, { role: 'ADMIN' })).status).toBe(
      404,
    );
    expect((await api(ana, 'POST', `/${orgA}/members/${target}/revoke`)).status).toBe(404);
    expect(await rolesOf(orgB)).toEqual(['OWNER']);
  });

  it('todas las rutas con :orgId usan el control de acceso', () => {
    // Una ruta nueva sin @OrganizationAccess no documenta orgId como uuid ni responde 404.
    const { paths } = createOpenApiDocument(app);
    const scoped = Object.entries(paths).filter(([path]) => path.includes('{orgId}'));
    expect(scoped.length).toBeGreaterThan(0);
    for (const [path, item] of scoped) {
      for (const operation of Object.values(item) as {
        parameters?: { name: string; schema?: { format?: string } }[];
        responses: Record<string, unknown>;
      }[]) {
        const org = operation.parameters?.find((parameter) => parameter.name === 'orgId');
        expect(org?.schema?.format, path).toBe('uuid');
        expect(Object.keys(operation.responses), path).toEqual(
          expect.arrayContaining(['401', '404']),
        );
      }
    }
  });
});

describe('miembros y permisos', () => {
  it('solo el propietario ve los datos legales, también en la base', async () => {
    const ana = await person();
    const org = await organizationOf(ana);
    expect((await api(ana, 'GET', `/${org}/legal-info`)).json).toMatchObject({
      documentType: 'NIT',
      legalName: 'Prueba S.A.S.',
      notificationCity: { id: neivaId, name: 'Neiva', department: 'Huila' },
    });
    const read = (user: string, context: 'panel' | 'cuenta') => {
      const query = sql`select 1 from organization_legal_info`;
      return context === 'panel'
        ? db.asOrganization(user, org, async (tx) => (await tx.execute(query)).rowCount)
        : db.asAccount(user, async (tx) => (await tx.execute(query)).rowCount);
    };
    expect(await read(ana.id, 'panel')).toBe(1);
    expect(await read(ana.id, 'cuenta')).toBe(0);
    for (const role of ['ADMIN', 'EMPLOYEE']) {
      const member = await join(org, role);
      expect((await api(member, 'GET', `/${org}/legal-info`)).status, role).toBe(403);
      expect(await read(member.id, 'panel'), role).toBe(0);
    }
  });

  it('muestra correos solo a quien administra miembros', async () => {
    const ana = await person();
    const org = await organizationOf(ana);
    const admin = await join(org, 'ADMIN');
    const employee = await join(org, 'EMPLOYEE');
    for (const [who, visible] of [
      [ana, true],
      [admin, true],
      [employee, false],
    ] as const) {
      const { items } = (await api(who, 'GET', `/${org}/members`)).json;
      expect(items).toHaveLength(3);
      expect(
        items.every((item: { email: string | null }) => (item.email !== null) === visible),
      ).toBe(true);
    }
  });

  it('el empleado no administra miembros y el administrador no toca propietarios', async () => {
    const ana = await person();
    const org = await organizationOf(ana);
    const ownerId = await memberId(org, ana.id);
    const admin = await join(org, 'ADMIN');
    const employee = await join(org, 'EMPLOYEE');
    const patch = (who: Person, id: string, role: string) =>
      api(who, 'PATCH', `/${org}/members/${id}`, { role }).then((response) => response.status);
    const revoke = (who: Person, id: string) =>
      api(who, 'POST', `/${org}/members/${id}/revoke`).then((response) => response.status);

    expect(await patch(employee, employee.memberId, 'ADMIN')).toBe(403);
    expect(await revoke(employee, admin.memberId)).toBe(403);
    expect(await patch(admin, ownerId, 'EMPLOYEE')).toBe(403);
    expect(await revoke(admin, ownerId)).toBe(403);
    expect(await patch(admin, admin.memberId, 'OWNER')).toBe(403);
    expect(await rolesOf(org)).toEqual(['ADMIN', 'EMPLOYEE', 'OWNER']);

    expect(await patch(admin, employee.memberId, 'ADMIN')).toBe(204);
    expect(await revoke(admin, employee.memberId)).toBe(204);
    expect((await api(employee, 'GET', `/${org}`)).status).toBe(404);
    expect(await rolesOf(org)).toEqual(['ADMIN', 'OWNER']);
    const { rows } = await owner.query(
      "select action, changes from audit_logs where organization_id = $1 and target_type = 'membership' order by created_at",
      [org],
    );
    expect(rows).toEqual([
      { action: 'member.role_changed', changes: { from: 'EMPLOYEE', to: 'ADMIN' } },
      { action: 'member.revoked', changes: { role: 'ADMIN' } },
    ]);
  });

  it('la base aplica las mismas reglas aunque la API no compruebe el permiso', async () => {
    const ana = await person();
    const org = await organizationOf(ana);
    const ownerId = await memberId(org, ana.id);
    const admin = await join(org, 'ADMIN');
    const employee = await join(org, 'EMPLOYEE');
    const outsider = await person();
    const run = (user: string, statement: SQL) =>
      expect(db.asOrganization(user, org, (tx) => tx.execute(statement))).rejects;
    const revokeOwner = sql`select app.revoke_member(${ownerId})`;
    await run(employee.id, revokeOwner).toMatchObject({ cause: { code: 'MP403' } });
    await run(admin.id, revokeOwner).toMatchObject({ cause: { message: 'OWNER_REQUIRED' } });
    await run(outsider.id, revokeOwner).toMatchObject({ cause: { code: 'MP404' } });
    for (const internal of [
      sql`select * from app.lock_member(${ownerId})`,
      sql`select app.require_active_owner(${org})`,
      sql`update organization_legal_info set legal_name = 'x'`,
      sql`insert into memberships (organization_id, user_id, role_id) select ${org}, ${admin.id}, id from roles`,
    ]) {
      await run(ana.id, internal).toMatchObject({ cause: { code: '42501' } });
    }
    // El alta solo funciona desde la cuenta, no desde un panel.
    await run(
      ana.id,
      sql`select app.create_organization('Otra', 'COMPANY', 'Otra', 'NIT', '900000001', 'Dirección', ${neivaId}, '+573000000000')`,
    ).toMatchObject({ cause: { code: 'MP403' } });
  });

  it('conserva siempre un propietario activo, también con cambios simultáneos', async () => {
    const ana = await person();
    const org = await organizationOf(ana);
    const ownerId = await memberId(org, ana.id);
    expect((await api(ana, 'POST', `/${org}/members/${ownerId}/revoke`)).status).toBe(409);
    expect((await api(ana, 'PATCH', `/${org}/members/${ownerId}`, { role: 'ADMIN' })).status).toBe(
      409,
    );

    for (let round = 0; round < 10; round += 1) {
      const first = await person();
      const shared = await organizationOf(first);
      const firstId = await memberId(shared, first.id);
      const second = await join(shared, 'OWNER');
      // Cada propietario retira al otro a la vez: solo uno puede lograrlo.
      const results = await Promise.all([
        api(first, 'POST', `/${shared}/members/${second.memberId}/revoke`),
        api(second, 'POST', `/${shared}/members/${firstId}/revoke`),
      ]);
      expect(results.filter((result) => result.status === 204)).toHaveLength(1);
      expect(await rolesOf(shared)).toEqual(['OWNER']);
    }
  });
});

describe('documentación OpenAPI', () => {
  it('describe cuerpos y respuestas con los esquemas de contracts', () => {
    const { paths } = createOpenApiDocument(app);
    const create = paths['/api/v1/orgs']!.post!;
    expect(JSON.stringify(create.requestBody)).toContain('notificationAddress');
    expect(JSON.stringify(create.responses['201'])).toContain('listingLimit');
  });

  it('se publica en desarrollo, pero no en producción', async () => {
    expect((await fetch(`${base}/api/docs-json`)).status).toBe(200);

    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ENV)
      .useValue({ ...app.get<Env>(ENV), NODE_ENV: 'production' })
      .compile();
    const production = module.createNestApplication<NestExpressApplication>({ logger: false });
    configureApp(production);
    await production.listen(0, '127.0.0.1');
    try {
      const url = await production.getUrl();
      expect((await fetch(`${url}/api/health/live`)).status).toBe(200);
      for (const path of ['docs', 'docs-json', 'docs-yaml']) {
        expect((await fetch(`${url}/api/${path}`)).status, path).toBe(404);
      }
    } finally {
      await production.close();
    }
  });
});
