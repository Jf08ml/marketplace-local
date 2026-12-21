import { randomUUID } from 'node:crypto';
import { PERMISSIONS, ROLE_PERMISSIONS } from '@marketplace/contracts';
import { sql, type SQL } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadEnv } from '../../src/config/env.js';
import { DatabaseService, type Transaction } from '../../src/database/database.service.js';
import { addMember, createJob, createOrganization, createUser, owner } from './fixtures.js';

let db: DatabaseService;
let ana: string;
let beto: string;
let orgA: string;
let orgB: string;

const query = (statement: SQL) => async (tx: Transaction) =>
  (await tx.execute(statement)).rows.map((row) => Object.values(row)[0]);
const denied = (work: Promise<unknown>) =>
  expect(work).rejects.toMatchObject({ cause: { code: '42501' } });

const probeIds = query(sql`select organization_id from rls_probe`);
const insertProbe = (orgId: string) =>
  query(sql`insert into rls_probe (organization_id) values (${orgId})`);

beforeAll(async () => {
  // Tabla con el patrón que usarán negocios y publicaciones.
  await owner.query(`
    create table rls_probe (id uuid primary key default uuidv7(), organization_id uuid not null);
    alter table rls_probe enable row level security;
    grant select, insert, update, delete on rls_probe to app_user, app_worker;
    create policy probe_tenant on rls_probe to app_user
      using (organization_id = (select app.current_org_id()))
      with check (organization_id = (select app.current_org_id()));
    create policy probe_worker on rls_probe to app_worker
      using (organization_id = (select app.worker_org_id()))
      with check (organization_id = (select app.worker_org_id()));
  `);
  db = new DatabaseService(loadEnv());
  [ana, beto] = await Promise.all([createUser(), createUser()]);
  [orgA, orgB] = await Promise.all([createOrganization(), createOrganization()]);
  await addMember(orgA, ana, 'OWNER');
  await addMember(orgB, beto, 'OWNER');
  await owner.query('insert into rls_probe (organization_id) values ($1), ($2)', [orgA, orgB]);
});

afterAll(async () => {
  await db?.onApplicationShutdown();
  await owner.query('drop table if exists rls_probe');
  await owner.end();
});

describe('panel comercial', () => {
  it('solo lee su organización', async () => {
    expect(await db.asOrganization(ana, orgA, probeIds)).toEqual([orgA]);
  });

  it('no ve nada al pedir una organización ajena', async () => {
    expect(await db.asOrganization(ana, orgB, probeIds)).toEqual([]);
    expect(await db.asOrganization(ana, orgB, query(sql`select id from organizations`))).toEqual(
      [],
    );
    expect(await db.asOrganization(ana, orgB, query(sql`select id from memberships`))).toEqual([]);
  });

  it('no crea, mueve, edita ni borra filas ajenas', async () => {
    await denied(db.asOrganization(ana, orgA, insertProbe(orgB)));
    await denied(
      db.asOrganization(ana, orgA, query(sql`update rls_probe set organization_id = ${orgB}`)),
    );
    const removed = query(sql`delete from rls_probe where organization_id = ${orgB} returning id`);
    expect(await db.asOrganization(ana, orgA, removed)).toEqual([]);
  });

  it('pierde el acceso al revocar la membresía o suspender la cuenta u organización', async () => {
    const [user, org] = await Promise.all([createUser(), createOrganization()]);
    await addMember(org, user, 'ADMIN');
    const visible = () => db.asOrganization(user, org, query(sql`select id from organizations`));
    expect(await visible()).toEqual([org]);

    for (const [table, key, id, blocked] of [
      ['memberships', 'user_id', user, 'REVOKED'],
      ['users', 'id', user, 'SUSPENDED'],
      ['organizations', 'id', org, 'SUSPENDED'],
    ]) {
      await owner.query(`update ${table} set status = $1 where ${key} = $2`, [blocked, id]);
      expect(await visible(), `${table} bloqueado`).toEqual([]);
      await owner.query(`update ${table} set status = 'ACTIVE' where ${key} = $1`, [id]);
    }
    expect(await visible()).toEqual([org]);
  });

  it('no puede cambiar membresías, límites ni estados directamente', async () => {
    const run = (statement: SQL) => db.asOrganization(ana, orgA, query(statement));
    await denied(run(sql`update organizations set listing_limit = 999`));
    await denied(run(sql`update memberships set status = 'REVOKED'`));
    await denied(run(sql`update users set status = 'ACTIVE'`));
  });

  it('aplica los permisos de cada rol', async () => {
    for (const [role, expected] of Object.entries(ROLE_PERMISSIONS)) {
      const user = await createUser();
      await addMember(orgA, user, role);
      const granted = await db.asOrganization(user, orgA, async (tx) => {
        const codes: string[] = [];
        for (const code of PERMISSIONS) {
          const [allowed] = await query(sql`select app.has_permission(${code})`)(tx);
          if (allowed) codes.push(code);
        }
        return codes;
      });
      expect(granted, role).toEqual([...expected]);
    }
  });

  it('no concede permisos en una organización ajena', async () => {
    const check = query(sql`select app.has_permission('listings.edit')`);
    expect(await db.asOrganization(ana, orgB, check)).toEqual([false]);
  });
});

describe('cuenta personal', () => {
  it('lista las organizaciones propias, sin abrir los datos del panel', async () => {
    expect(await db.asAccount(ana, query(sql`select id from organizations`))).toEqual([orgA]);
    expect(await db.asAccount(ana, probeIds)).toEqual([]);
  });

  it('solo lee y edita su propio perfil', async () => {
    const rename = query(sql`update user_profiles set full_name = 'Ana' returning user_id`);
    expect(await db.asAccount(ana, rename)).toEqual([ana]);
    expect(await db.asAccount(ana, query(sql`select id from users`))).toEqual([ana]);
    const change = query(sql`update user_profiles set user_id = ${randomUUID()}`);
    await denied(db.asAccount(ana, change));
  });

  it('rechaza un identificador vacío en lugar de cambiar de contexto', () => {
    expect(() => db.asOrganization(ana, '', probeIds)).toThrow(TypeError);
  });
});

describe('contexto por transacción', () => {
  it('no se filtra entre peticiones que comparten conexiones', async () => {
    const calls = Array.from({ length: 200 }, (_, index) => {
      const [user, org] = index % 2 ? [ana, orgA] : [beto, orgB];
      return db.asOrganization(user, org, async (tx) => {
        await tx.execute(sql`select pg_sleep(0.002)`);
        return { expected: org, actual: await probeIds(tx) };
      });
    });
    for (const { expected, actual } of await Promise.all(calls)) expect(actual).toEqual([expected]);
  });

  it('se borra después de un error', async () => {
    await expect(db.asOrganization(ana, orgA, query(sql`select 1 / 0`))).rejects.toThrow();
    const stale = query(sql`select nullif(current_setting('app.org_id', true), '')`);
    const results = await Promise.all(Array.from({ length: 20 }, () => db.asAccount(beto, stale)));
    expect(results.flat().every((value) => value === null)).toBe(true);
  });
});

describe('marketplace público', () => {
  it.each(['users', 'organizations', 'memberships', 'jobs', 'audit_logs', 'rls_probe'])(
    'no puede leer la tabla %s',
    async (table) => {
      await denied(db.asPublic(query(sql`select 1 from ${sql.identifier(table)}`)));
    },
  );
});

describe('worker', () => {
  it('solo accede a la organización de la tarea en ejecución', async () => {
    const running = await createJob(orgA, 'RUNNING');
    expect(await db.asJob(running, probeIds)).toEqual([orgA]);
    await denied(db.asJob(running, insertProbe(orgB)));
  });

  it.each(['QUEUED', 'SUCCEEDED', 'DEAD', 'CANCELLED'])('no usa una tarea %s', async (status) => {
    expect(await db.asJob(await createJob(orgA, status), probeIds)).toEqual([]);
  });

  it('obtiene solo el recurso autorizado', async () => {
    const subject = randomUUID();
    const job = await createJob(null, 'RUNNING', subject);
    const read = (type: string) => query(sql`select app.worker_subject_id(${type})`);
    expect(await db.asJob(job, read('MEDIA'))).toEqual([subject]);
    expect(await db.asJob(job, read('OTHER'))).toEqual([null]);
    expect(await db.asJob(job, probeIds)).toEqual([]);
  });

  it('no cambia el alcance de una tarea ni lee datos privados', async () => {
    const job = await createJob(orgA, 'RUNNING');
    await denied(db.asJob(job, query(sql`update jobs set organization_id = ${orgB}`)));
    await denied(db.asJob(job, query(sql`select 1 from users`)));
    await denied(db.asJob(job, query(sql`select 1 from audit_logs`)));
  });
});

describe('plataforma', () => {
  it('exige un administrador vigente y no expone correos', async () => {
    const organizations = query(sql`select id from organizations`);
    const admin = await createUser();
    expect(await db.asPlatform(admin, organizations)).toEqual([]);

    await owner.query('insert into platform_admins (user_id) values ($1)', [admin]);
    expect(await db.asPlatform(admin, organizations)).toEqual(expect.arrayContaining([orgA, orgB]));
    await denied(db.asPlatform(admin, query(sql`select email from users`)));
    await denied(db.asPlatform(admin, query(sql`delete from audit_logs`)));
    const promote = query(sql`insert into platform_admins (user_id) values (${ana})`);
    await denied(db.asPlatform(admin, promote));

    await owner.query('update platform_admins set revoked_at = now() where user_id = $1', [admin]);
    expect(await db.asPlatform(admin, organizations)).toEqual([]);
  });
});
