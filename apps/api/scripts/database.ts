import { fileURLToPath } from 'node:url';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';

/** Roles de ejecución. app_owner solo aplica migraciones. */
export const RUNTIME_ROLES = {
  app_public: 'DATABASE_URL_PUBLIC',
  app_user: 'DATABASE_URL_USER',
  app_platform: 'DATABASE_URL_PLATFORM',
  app_worker: 'DATABASE_URL_WORKER',
  app_auth: 'DATABASE_URL_AUTH',
} as const;

const ROLES = { app_owner: 'DATABASE_URL_OWNER', ...RUNTIME_ROLES };
const MIGRATION_LOCK = 727_001;

export function requireUrl(name: string): URL {
  const value = process.env[name];
  if (!value) throw new Error(`Falta ${name}. Ejecuta \`pnpm env:create\`.`);
  return new URL(value);
}

export function databaseName(url: URL): string {
  return decodeURIComponent(url.pathname.slice(1));
}

export function withDatabase(url: URL, name: string): URL {
  const copy = new URL(url);
  copy.pathname = `/${name}`;
  return copy;
}

export async function withClient<T>(url: URL, use: (client: pg.Client) => Promise<T>): Promise<T> {
  const client = new pg.Client({ connectionString: url.href });
  await client.connect();
  try {
    return await use(client);
  } finally {
    await client.end();
  }
}

/** Crea base, roles, extensiones y permisos mínimos. Se puede repetir. */
export async function prepareDatabase(adminUrl: URL): Promise<void> {
  const name = databaseName(adminUrl);
  const database = pg.escapeIdentifier(name);

  await withClient(withDatabase(adminUrl, 'postgres'), async (client) => {
    const { rowCount } = await client.query('select 1 from pg_database where datname = $1', [name]);
    if (!rowCount) await client.query(`create database ${database}`);
  });

  await withClient(adminUrl, async (client) => {
    await client.query('begin');
    for (const [role, variable] of Object.entries(ROLES)) {
      const url = requireUrl(variable);
      if (decodeURIComponent(url.username) !== role)
        throw new Error(`${variable} debe usar ${role}.`);
      const password = client.escapeLiteral(decodeURIComponent(url.password));
      const { rowCount } = await client.query('select 1 from pg_roles where rolname = $1', [role]);
      await client.query(
        `${rowCount ? 'alter' : 'create'} role ${role} login password ${password}`,
      );
    }
    const all = Object.keys(ROLES).join(', ');
    await client.query(`
      create extension if not exists postgis;
      create extension if not exists pg_trgm;
      create extension if not exists unaccent;
      revoke all on database ${database} from public;
      grant connect on database ${database} to ${all};
      grant create on database ${database} to app_owner;
      revoke all on schema public from public;
      grant usage on schema public to ${all};
      grant create on schema public to app_owner;
    `);
    await client.query('commit');
  });
}

export async function runMigrations(ownerUrl: URL): Promise<void> {
  await withClient(ownerUrl, async (client) => {
    await client.query('select pg_advisory_lock($1)', [MIGRATION_LOCK]);
    await migrate(drizzle(client), {
      migrationsFolder: fileURLToPath(new URL('../migrations', import.meta.url)),
    });
  });
}

/** Borra y recrea una base. Solo acepta una base de este equipo. */
export async function recreateDatabase(adminUrl: URL): Promise<void> {
  const local = ['127.0.0.1', 'localhost', '[::1]'].includes(adminUrl.hostname);
  const name = databaseName(adminUrl);
  if (!local || process.env.NODE_ENV === 'production' || !/^marketplace(_test)?$/.test(name)) {
    throw new Error('Solo se puede recrear la base local del proyecto.');
  }
  await withClient(withDatabase(adminUrl, 'postgres'), (client) =>
    client.query(`drop database if exists ${pg.escapeIdentifier(name)} with (force)`),
  );
  await prepareDatabase(adminUrl);
}
