import { afterAll, describe, expect, it } from 'vitest';
import { RUNTIME_ROLES } from '../../scripts/database.js';
import { owner } from './fixtures.js';

// Revisa el catálogo de PostgreSQL para detectar tablas o funciones mal protegidas en el futuro.
const runtimeRoles = Object.keys(RUNTIME_ROLES);
const names = async (statement: string, values: unknown[] = []) =>
  (await owner.query(statement, values)).rows.map((row) => Object.values(row).join(' '));

afterAll(() => owner.end());

const NOT_EXTENSION = (catalog: string, alias: string) => `not exists (
  select 1 from pg_depend d
  where d.classid = '${catalog}'::regclass and d.objid = ${alias}.oid and d.deptype = 'e')`;

describe('protecciones de la base de datos', () => {
  it('toda tabla del proyecto tiene RLS', async () => {
    const unprotected = await names(`
      select c.relname from pg_class c
      where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p')
        and not c.relrowsecurity and ${NOT_EXTENSION('pg_class', 'c')}`);
    expect(unprotected).toEqual([]);
  });

  it('ninguna función propia es ejecutable por PUBLIC', async () => {
    const open = await names(`
      select p.oid::regprocedure from pg_proc p
      cross join lateral aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
      where p.pronamespace in ('app'::regnamespace, 'pub'::regnamespace, 'public'::regnamespace)
        and a.grantee = 0 and ${NOT_EXTENSION('pg_proc', 'p')}`);
    expect(open).toEqual([]);
  });

  it('toda función SECURITY DEFINER fija search_path', async () => {
    const unsafe = await names(`
      select p.oid::regprocedure from pg_proc p
      where p.pronamespace = 'app'::regnamespace and p.prosecdef
        and not coalesce(array_to_string(p.proconfig, ',') like '%search_path=%', false)`);
    expect(unsafe).toEqual([]);
  });

  it('ningún rol de la aplicación puede saltarse las reglas', async () => {
    const privileged = await names(
      `select rolname from pg_roles where rolname = any($1)
        and (rolsuper or rolbypassrls or rolcreaterole or rolcreatedb)`,
      [[...runtimeRoles, 'app_owner']],
    );
    const memberships = await names(
      `select m.member::regrole, m.roleid::regrole from pg_auth_members m
       where m.member::regrole::text = any($1)`,
      [runtimeRoles],
    );
    const owned = await names(
      'select relname from pg_class where relowner::regrole::text = any($1)',
      [runtimeRoles],
    );
    expect({ privileged, memberships, owned }).toEqual({
      privileged: [],
      memberships: [],
      owned: [],
    });
  });

  it('app_public no tiene privilegios sobre tablas', async () => {
    const readable = await names(`
      select c.relname from pg_class c
      where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p', 'v', 'm')
        and (has_any_column_privilege('app_public', c.oid, 'select, insert, update, references')
          or has_table_privilege('app_public', c.oid, 'delete, truncate'))
        and ${NOT_EXTENSION('pg_class', 'c')}`);
    expect(readable).toEqual([]);
  });

  it('ningún rol de ejecución puede crear objetos', async () => {
    const creators = await names(
      `select r, s from unnest($1::text[]) r cross join unnest(array['app', 'pub', 'public']) s
       where has_schema_privilege(r, s, 'create')`,
      [runtimeRoles],
    );
    expect(creators).toEqual([]);
  });

  it('solo app_auth accede a credenciales, sesiones y enlaces', async () => {
    const readers = await names(
      `select r, t from unnest($1::text[]) r
       cross join unnest(array['auth_accounts', 'sessions', 'verification_tokens',
         'two_factor_credentials']) t
       where r <> 'app_auth' and has_any_column_privilege(r, t, 'select, insert, update')`,
      [runtimeRoles],
    );
    expect(readers).toEqual([]);
  });

  it('los consentimientos no se pueden modificar ni borrar', async () => {
    const writers = await names(
      `select r from unnest($1::text[]) r
       where has_any_column_privilege(r, 'user_consents', 'update')
         or has_table_privilege(r, 'user_consents', 'delete, truncate')`,
      [runtimeRoles],
    );
    expect(writers).toEqual([]);
  });

  it('la auditoría no se puede modificar ni borrar', async () => {
    const writers = await names(
      `select r from unnest($1::text[]) r
       where has_any_column_privilege(r, 'audit_logs', 'update')
         or has_table_privilege(r, 'audit_logs', 'delete, truncate')`,
      [runtimeRoles],
    );
    expect(writers).toEqual([]);
  });
});
