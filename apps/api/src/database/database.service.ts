import { Inject, Injectable, Logger, type OnApplicationShutdown } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { ENV, type Env, type WorkerEnv } from '../config/env.js';
import * as schema from './schema/index.js';

type Database = NodePgDatabase<typeof schema>;
export type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0];
type Work<T> = (tx: Transaction) => Promise<T>;

type Access = 'public' | 'user' | 'platform' | 'worker' | 'auth';
interface Context {
  userId?: string;
  orgId?: string;
  jobId?: string;
}

const POOL_SIZE: Record<Access, number> = { public: 5, user: 8, platform: 2, worker: 2, auth: 3 };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Única entrada a la base de datos. Cada método usa su propia credencial y abre una
 * transacción; el contexto se borra al terminarla. No expone conexiones sin contexto.
 */
@Injectable()
export class DatabaseService implements OnApplicationShutdown {
  private readonly logger = new Logger(DatabaseService.name);
  /** El worker aparte solo tiene la suya. */
  private readonly pools: Partial<Record<Access, pg.Pool>>;

  constructor(@Inject(ENV) env: Env | WorkerEnv) {
    const pool = (access: Access, connectionString: string) => {
      const created = new pg.Pool({
        connectionString,
        max: POOL_SIZE[access],
        application_name: `marketplace-${access}`,
        connectionTimeoutMillis: 5_000,
        statement_timeout: 15_000,
        idle_in_transaction_session_timeout: 30_000,
      });
      // Una conexión inactiva que se cae no debe terminar el proceso.
      created.on('error', (error) => this.logger.error(`Conexión ${access}: ${error.message}`));
      return created;
    };
    this.pools = {
      worker: pool('worker', env.DATABASE_URL_WORKER),
      ...('DATABASE_URL_USER' in env && {
        public: pool('public', env.DATABASE_URL_PUBLIC),
        user: pool('user', env.DATABASE_URL_USER),
        platform: pool('platform', env.DATABASE_URL_PLATFORM),
        auth: pool('auth', env.DATABASE_URL_AUTH),
      }),
    };
  }

  /** Marketplace, incluso cuando la persona inició sesión. */
  asPublic<T>(work: Work<T>): Promise<T> {
    return this.run('public', {}, work);
  }

  /** Cuenta personal: perfil, solicitudes propias y lista de organizaciones. */
  asAccount<T>(userId: string, work: Work<T>): Promise<T> {
    return this.run('user', { userId: requireId(userId) }, work);
  }

  /** Panel comercial. Sin membresía activa no se ve ninguna fila de la organización. */
  asOrganization<T>(userId: string, orgId: string, work: Work<T>): Promise<T> {
    return this.run('user', { userId: requireId(userId), orgId: requireId(orgId) }, work);
  }

  asPlatform<T>(userId: string, work: Work<T>): Promise<T> {
    return this.run('platform', { userId: requireId(userId) }, work);
  }

  /** Tarea en ejecución: el alcance sale de la fila en `jobs`. */
  asJob<T>(jobId: string, work: Work<T>): Promise<T> {
    return this.run('worker', { jobId: requireId(jobId) }, work);
  }

  /** Tomar y cerrar tareas. Solo lo usa el módulo de tareas; no da acceso a ningún dato. */
  asQueue<T>(work: Work<T>): Promise<T> {
    return this.run('worker', {}, work);
  }

  /** Credenciales y sesiones. Solo lo usa el módulo de autenticación. */
  asAuth<T>(work: Work<T>): Promise<T> {
    return this.run('auth', {}, work);
  }

  async checkConnections(): Promise<void> {
    await Promise.all(Object.values(this.pools).map((pool) => pool.query('select 1')));
  }

  async onApplicationShutdown(): Promise<void> {
    await Promise.all(Object.values(this.pools).map((pool) => pool.end()));
  }

  private run<T>(access: Access, context: Context, work: Work<T>): Promise<T> {
    const pool = this.pools[access];
    if (!pool) throw new Error(`Este proceso no tiene la conexión ${access}.`);
    return drizzle(pool, { schema, casing: 'snake_case' }).transaction(async (tx) => {
      // Se fijan los tres valores siempre: un dato ausente queda vacío, nunca heredado.
      await tx.execute(sql`select
        set_config('app.user_id', ${context.userId ?? ''}, true),
        set_config('app.org_id', ${context.orgId ?? ''}, true),
        set_config('app.job_id', ${context.jobId ?? ''}, true)`);
      return work(tx);
    });
  }
}

/** Evita que un identificador vacío convierta el panel en contexto de cuenta. */
function requireId(value: string): string {
  if (!UUID.test(value)) throw new TypeError('Identificador de contexto inválido.');
  return value;
}
